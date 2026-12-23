"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { skillAgentEnabled } from "@/lib/agent/enabled";
import { allow } from "@/lib/agent/limits";
import { ANSWER_KEYS } from "@/lib/agent/rules";
import { dueTrigger, loadPlans, loadRuns, skillDemoMode } from "@/lib/agent/service";
import { triggerAgent } from "@/lib/agent/trigger";
import { requireRole, type Profile, type Role } from "@/lib/auth";
import { addDaysISO, todayISO } from "@/lib/dates";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type AgentActionResult = { ok: true } | { ok: false; code: "off" | "failed" | "stale" | "limited" | "invalid" };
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
  return started.runId ? { ok: true } : no(started.limited ? "limited" : "failed");
}

/** يكمل خطوة مستحقة عند فتح صفحة المعلمة (إجابة لم تُعالج، أسرة لم ترد، موعد مراجعة). الخادم يعيد حساب الاستحقاق. */
export async function continueSkillAgent(skillId: string): Promise<AgentActionResult> {
  const profile = await gate("teacher");
  if (blocked(profile)) return profile;
  if (!z.uuid().safeParse(skillId).success) return no("invalid");
  try {
    const db = await createClient();
    const [plans, runs] = await Promise.all([loadPlans(db, skillId), loadRuns(db, skillId)]);
    const due = dueTrigger(plans, runs);
    if (due) await triggerAgent(db, profile, skillId, due.trigger, due.key);
    refresh();
    return { ok: true };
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
  if (!error) await triggerAgent(db, profile, skillId, "family_answer", runId);
  refresh();
  return error ? rpcError(error) : { ok: true };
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
  if (!error && decision === "reject") await triggerAgent(db, profile, skillId, "plan_rejected", planId);
  refresh();
  return error ? rpcError(error) : { ok: true };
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
 * وضع العرض فقط: يعيد تواريخ هذه المهارة سبعة أيام إلى الوراء ويضيف أسبوع متابعة موسومًا simulated،
 * فيحين موعد المراجعة اليوم ويعمل الوكيل كما في الواقع.
 */
export async function advanceDemoWeek(skillId: string, scenario: "improved" | "dropped"): Promise<AgentActionResult> {
  if (!skillDemoMode()) return no("off");
  const profile = await gate("teacher");
  if (blocked(profile)) return profile;
  if (!z.uuid().safeParse(skillId).success || !["improved", "dropped"].includes(scenario)) return no("invalid");
  try {
    const db = await createClient();
    const plan = (await loadPlans(db, skillId)).find(p => p.status === "active"); // RLS: خطة طالبها فقط
    if (!plan || plan.review_date! <= todayISO()) return no("stale");
    const admin = createAdminClient();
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
    await triggerAgent(db, profile, skillId, "review_due", plan.id);
    refresh();
    return { ok: true };
  } catch {
    return no("failed");
  }
}
