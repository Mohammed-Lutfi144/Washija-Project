"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { skillAgentEnabled } from "@/lib/agent/enabled";
import { ANSWERS } from "@/lib/agent/rules";
import { advanceAgent, loadPlans, readMeasure, skillDemoMode, trialPeriod, type PlanRow } from "@/lib/agent/service";
import { requireRole } from "@/lib/auth";
import { addDaysISO, todayISO } from "@/lib/dates";
import { evaluate } from "@/lib/skills/outcome";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type AgentActionResult = { ok: boolean; message?: string; offline?: boolean };

const off: AgentActionResult = { ok: false, message: "هذه الميزة غير متاحة حاليًا." };
const failed: AgentActionResult = { ok: false, message: "تعذّر الحفظ الآن. حاول مرة أخرى." };
const stale: AgentActionResult = { ok: false, message: "تغيّرت الحالة منذ فتح الصفحة. راجع النسخة الحالية." };

function refresh() {
  revalidatePath("/teacher/students/[id]", "page");
  revalidatePath("/parent");
}
const rpcResult = (error: { code?: string } | null): AgentActionResult =>
  !error ? { ok: true } : error.code === "P0001" || error.code === "42501" ? stale : failed;

/** المعلم يطلب خطوة الوكيل التالية: سؤال للأسرة أو مسودة. simulate يعمل في وضع العرض فقط. */
export async function runSkillAgent(skillId: string, simulate = false): Promise<AgentActionResult> {
  if (!skillAgentEnabled()) return off;
  const profile = await requireRole("teacher");
  if (!z.uuid().safeParse(skillId).success) return failed;
  if (simulate === true && !skillDemoMode()) return off;
  try {
    const result = await advanceAgent(await createClient(), createAdminClient(), profile.id, skillId, simulate === true);
    refresh();
    return result;
  } catch {
    return failed;
  }
}

export async function answerSkillQuestion(runId: string, answer: string): Promise<AgentActionResult> {
  if (!skillAgentEnabled()) return off;
  await requireRole("parent");
  if (!z.uuid().safeParse(runId).success || !Object.hasOwn(ANSWERS, answer)) return failed;
  const { error } = await (await createClient()).rpc("answer_skill_question", { p_run: runId, p_answer: answer });
  refresh();
  return rpcResult(error);
}

const Decision = z.object({
  planId: z.uuid(), version: z.int().positive(),
  decision: z.enum(["approve", "reject", "start", "accept", "revise"]), note: z.string().trim().max(300).optional(),
});

/** تتحقق القاعدة من الدور والعلاقة والحالة والإصدار داخل decide_plan. */
export async function decideSkillPlan(input: z.input<typeof Decision>): Promise<AgentActionResult> {
  if (!skillAgentEnabled()) return off;
  await requireRole(["teacher", "parent"]);
  const parsed = Decision.safeParse(input);
  if (!parsed.success) return failed;
  const { planId, version, decision, note } = parsed.data;
  const { error } = await (await createClient()).rpc("decide_plan", { p_plan: planId, p_version: version, p_decision: decision, p_note: note ?? null });
  refresh();
  return rpcResult(error);
}

const Revision = z.object({
  planId: z.uuid(), version: z.int().positive(),
  hypothesis: z.string().trim().min(10).max(400), action: z.string().trim().min(10).max(400),
});

export async function reviseSkillPlan(input: z.input<typeof Revision>): Promise<AgentActionResult> {
  if (!skillAgentEnabled()) return off;
  await requireRole("teacher");
  const parsed = Revision.safeParse(input);
  if (!parsed.success) return { ok: false, message: "اكتب الفرضية والخطوة (10 إلى 400 حرف لكل منهما)." };
  const { planId, version, hypothesis, action } = parsed.data;
  const { error } = await (await createClient()).rpc("revise_plan", { p_plan: planId, p_version: version, p_hypothesis: hypothesis, p_action: action });
  refresh();
  return rpcResult(error);
}

/** الخطة النشطة كما يراها المعلم عبر RLS. */
async function activePlan(skillId: string): Promise<PlanRow | null> {
  if (!z.uuid().safeParse(skillId).success) return null;
  const { open } = await loadPlans(await createClient(), skillId);
  return open?.status === "active" ? open : null;
}

/** أسبوع متابعة اصطناعي لوضع العرض فقط. الصفوف موسومة simulated وتعيد كتابة نفسها. */
export async function simulateFollowUp(skillId: string, scenario: "improved" | "dropped"): Promise<AgentActionResult> {
  if (!skillAgentEnabled() || !skillDemoMode()) return off;
  await requireRole("teacher");
  if (scenario !== "improved" && scenario !== "dropped") return failed;
  try {
    const plan = await activePlan(skillId);
    if (!plan) return stale;
    // المستقل من فرصتين يوميًا: 9/10 و7/10، أو 5/10 و3/10
    const independent = scenario === "improved" ? { school: [2, 1, 2, 2, 2], home: [1, 1, 1, 2, 2] } : { school: [1, 1, 1, 1, 1], home: [1, 0, 1, 0, 1] };
    const rows = (["school", "home"] as const).flatMap(environment => independent[environment].map((n, i) => ({
      student_skill_id: skillId, observer_id: environment === "school" ? plan.teacher_approved_by : plan.family_accepted_by,
      request_id: crypto.randomUUID(), environment, status: "observed", opportunities: 2, independent: n, prompted: 0,
      prompt_type: null, context: "محاكاة أسبوع المتابعة", observed_on: addDaysISO(plan.started_on!, i + 1), simulated: true,
    })));
    const admin = createAdminClient();
    const { from, to } = trialPeriod(plan);
    const cleared = await admin.from("skill_observations").delete()
      .eq("student_skill_id", skillId).eq("simulated", true).gte("observed_on", from).lte("observed_on", to);
    if (cleared.error) return failed;
    const { error } = await admin.from("skill_observations").insert(rows);
    refresh();
    return error ? failed : { ok: true };
  } catch {
    return failed;
  }
}

/** يحفظ نتيجة التجربة عند موعد المراجعة، من مجاميع الخادم فقط. */
export async function finishTrial(skillId: string): Promise<AgentActionResult> {
  if (!skillAgentEnabled()) return off;
  await requireRole("teacher");
  try {
    const plan = await activePlan(skillId);
    if (!plan) return stale;
    const after = await readMeasure(await createClient(), skillId, trialPeriod(plan));
    const early = todayISO() < plan.review_date!;
    if (early && !(skillDemoMode() && after.totals.simulated)) return { ok: false, message: "لم يحن موعد المراجعة بعد." };
    const outcome = evaluate(plan.baseline, after, plan.environment);
    if (!outcome) return { ok: false, message: "نحتاج ملاحظات إضافية من المكانين قبل المقارنة." };
    const { error } = await createAdminClient().from("intervention_plans")
      .update({ status: "completed", outcome, completed_at: new Date().toISOString() }).eq("id", plan.id).eq("status", "active");
    refresh();
    return error ? failed : { ok: true };
  } catch {
    return failed;
  }
}
