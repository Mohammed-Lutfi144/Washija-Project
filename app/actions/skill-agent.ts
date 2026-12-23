"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { demoTools, skillAgentEnabled } from "@/lib/agent/enabled";
import { allow } from "@/lib/agent/limits";
import { ANSWER_KEYS } from "@/lib/agent/rules";
import { runScheduledScan } from "@/lib/agent/scheduled";
import { authorizeSkill, failedRun, loadPlans, loadRuns } from "@/lib/agent/service";
import { triggerAgent } from "@/lib/agent/trigger";
import { requireRole, type Profile, type Role } from "@/lib/auth";
import { addDaysISO, todayISO } from "@/lib/dates";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type AgentActionResult = { ok: true } | { ok: false; code: "off" | "failed" | "stale" | "limited" | "invalid" | "agentIdle" };
const no = (code: Extract<AgentActionResult, { ok: false }>["code"]): AgentActionResult => ({ ok: false, code });

/** ترجع الرمز عند المنع، أو صاحب الجلسة. */
async function gate(role: Role | Role[]): Promise<Profile | AgentActionResult> {
  if (!skillAgentEnabled()) return no("off");
  const profile = await requireRole(role);
  return allow(profile.id, "action") ? profile : no("limited");
}
const blocked = (p: Profile | AgentActionResult): p is AgentActionResult => "ok" in p;
function refresh() {
  revalidatePath("/teacher/agent", "layout");
  revalidatePath("/parent/skill");
}
const rpcError = (error: { code?: string }) => no(error.code === "P0001" || error.code === "42501" ? "stale" : "failed");

/** زر المعلمة. المفتاح هو آخر تشغيل، فالنقر المزدوج لا يشغّل الوكيل مرتين. */
export async function runSkillAgent(skillId: string): Promise<AgentActionResult> {
  const profile = await gate("teacher");
  if (blocked(profile)) return profile;
  if (!z.uuid().safeParse(skillId).success) return no("invalid");
  const db = await createClient();
  const [latest] = await loadRuns(db, skillId, 1).catch(() => []);
  const started = await triggerAgent(db, profile, skillId, "teacher_request", latest ? `${latest.id}:${latest.status}` : "first");
  refresh();
  return started.started ? { ok: true } : no(started.limited ? "limited" : "failed");
}

/** زر «أعد المحاولة» بعد تشغيل توقف: الحدث نفسه من جديد، لا حدث ثانٍ. */
export async function retrySkillAgent(skillId: string): Promise<AgentActionResult> {
  const profile = await gate("teacher");
  if (blocked(profile)) return profile;
  if (!z.uuid().safeParse(skillId).success) return no("invalid");
  try {
    const db = await createClient();
    // RLS تتحقق من العلاقة قبل القراءة بمفتاح الخدمة
    const failed = (await authorizeSkill(db, skillId)) && (await failedRun(createAdminClient(), skillId));
    if (!failed) { refresh(); return no("stale"); }
    const started = await triggerAgent(db, profile, skillId, failed.trigger, failed.key);
    refresh();
    return started.started ? { ok: true } : no(started.limited ? "limited" : "failed");
  } catch {
    return no("failed");
  }
}

export async function answerSkillQuestion(input: { skillId: string; runId: string; answer: string; note?: string }): Promise<AgentActionResult> {
  const profile = await gate("parent");
  if (blocked(profile)) return profile;
  const parsed = z.object({ skillId: z.uuid(), runId: z.uuid(), answer: z.enum(ANSWER_KEYS), note: z.string().trim().max(200).optional() }).safeParse(input);
  if (!parsed.success) return no("invalid");
  const { skillId, runId, answer, note } = parsed.data;
  const db = await createClient();
  const { error } = await db.rpc("answer_skill_question", { p_run: runId, p_answer: answer, p_note: note ?? null });
  if (error) { refresh(); return rpcError(error); }
  // إعادة الإجابة نفسها مقبولة في القاعدة، فزر الإعادة يشغّل الوكيل دون إجابة ثانية
  if (!(await triggerAgent(db, profile, skillId, "family_answer", runId)).started) return no("agentIdle");
  refresh();
  return { ok: true };
}

const Decision = z.object({
  skillId: z.uuid(), planId: z.uuid(), version: z.int().positive(),
  decision: z.enum(["approve", "reject", "start", "accept", "revise"]), note: z.string().trim().max(300).optional(),
});
/** تتحقق القاعدة من الدور والعلاقة والحالة والإصدار داخل decide_plan. الرفض يعيد الوكيل للبحث عن بديل. */
export async function decideSkillPlan(input: z.input<typeof Decision>): Promise<AgentActionResult> {
  const profile = await gate(["teacher", "parent"]);
  if (blocked(profile)) return profile;
  const parsed = Decision.safeParse(input);
  if (!parsed.success) return no("invalid");
  const { skillId, planId, version, decision, note } = parsed.data;
  const db = await createClient();
  const { error } = await db.rpc("decide_plan", { p_plan: planId, p_version: version, p_decision: decision, p_note: note ?? null });
  if (error) { refresh(); return rpcError(error); }
  if (decision === "reject" && !(await triggerAgent(db, profile, skillId, "plan_rejected", planId)).started) return no("agentIdle");
  refresh();
  return { ok: true };
}

const Revision = z.object({
  planId: z.uuid(), version: z.int().positive(), note: z.string().trim().max(300).optional(),
  hypothesis: z.string().trim().min(10).max(400), action: z.string().trim().min(10).max(400),
});
export async function reviseSkillPlan(input: z.input<typeof Revision>): Promise<AgentActionResult> {
  const profile = await gate("teacher");
  if (blocked(profile)) return profile;
  const parsed = Revision.safeParse(input);
  if (!parsed.success) return no("invalid");
  const { planId, version, hypothesis, action, note } = parsed.data;
  const { error } = await (await createClient()).rpc("revise_plan", { p_plan: planId, p_version: version, p_hypothesis: hypothesis, p_action: action, p_note: note ?? null });
  refresh();
  return error ? rpcError(error) : { ok: true };
}

/**
 * لمدرسة العرض وحدها: يحرك الزمن ولا يشغّل الوكيل. الفحص المجدول هو الذي يجد ما حان موعده.
 * silence: سؤال مضى عليه أربعة أيام. improved/dropped: أسبوع متابعة اصطناعي موسوم simulated.
 */
export async function advanceDemoTime(skillId: string, scenario: "improved" | "dropped" | "silence"): Promise<AgentActionResult> {
  const profile = await gate("teacher");
  if (blocked(profile)) return profile;
  if (!demoTools(profile)) return no("off");
  if (!z.uuid().safeParse(skillId).success || !["improved", "dropped", "silence"].includes(scenario)) return no("invalid");
  try {
    const db = await createClient();
    const admin = createAdminClient();
    if (scenario === "silence") {
      const question = (await loadRuns(db, skillId)).find(r => r.status === "question"); // RLS: طالبها فقط
      if (!question) return no("stale");
      const moved = await admin.from("agent_runs").update({ created_at: new Date(Date.now() - 4 * 86_400_000).toISOString() }).eq("id", question.id).eq("status", "question");
      refresh();
      return moved.error ? no("failed") : { ok: true };
    }
    const plan = (await loadPlans(db, skillId)).find(p => p.status === "active");
    if (!plan || plan.review_date! <= todayISO()) return no("stale");
    const old = await admin.from("skill_observations").select("id, observed_on").eq("student_skill_id", skillId);
    if (old.error) return no("failed");
    const started_on = addDaysISO(plan.started_on!, -plan.review_days);
    // المستقل من فرصتين يوميًا: 9/10 و7/10، أو 5/10 و3/10
    const independent = scenario === "improved" ? { school: [2, 1, 2, 2, 2], home: [1, 1, 1, 2, 2] } : { school: [1, 1, 1, 1, 1], home: [1, 0, 1, 0, 1] };
    const rows = (["school", "home"] as const).flatMap(environment => independent[environment].map((n, i) => ({
      student_skill_id: skillId, observer_id: environment === "school" ? plan.teacher_approved_by : plan.family_accepted_by,
      request_id: crypto.randomUUID(), environment, status: "observed", opportunities: 2, independent: n, prompted: 0,
      prompt_type: null, context: "محاكاة أسبوع المتابعة", observed_on: addDaysISO(started_on, i + 1), simulated: true,
    })));
    // الخطة أولًا وبشرط تاريخها: نقرتان متزامنتان لا تقدّمان الزمن مرتين
    const moved = await admin.from("intervention_plans").update({ started_on, review_date: addDaysISO(started_on, plan.review_days) })
      .eq("id", plan.id).eq("status", "active").eq("started_on", plan.started_on!).select("id");
    if (moved.error || !moved.data.length) return no("stale");
    const shifted = await Promise.all((old.data ?? []).map(o => admin.from("skill_observations").update({ observed_on: addDaysISO(o.observed_on, -plan.review_days), simulated: true }).eq("id", o.id)));
    const added = await admin.from("skill_observations").insert(rows);
    if (added.error || shifted.some(r => r.error)) return no("failed");
    refresh();
    return { ok: true };
  } catch {
    return no("failed");
  }
}

/** لمدرسة العرض وحدها: الفحص اليومي نفسه، محصورًا في طلاب هذه المعلمة. */
export async function runDemoScan(): Promise<{ ok: true; checked: number; ran: number } | Extract<AgentActionResult, { ok: false }>> {
  const profile = await gate("teacher");
  if (blocked(profile)) return profile as Extract<AgentActionResult, { ok: false }>;
  if (!demoTools(profile)) return { ok: false, code: "off" };
  try {
    const { checked, ran } = await runScheduledScan(createAdminClient(), { onlyTeacher: profile.id, budgetMs: 55_000 });
    refresh();
    return { ok: true, checked, ran };
  } catch {
    return { ok: false, code: "failed" };
  }
}
