import "server-only";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { InterventionStatus, ObservationEnvironment, ProgressForecast } from "@/lib/contracts/agent";
import { addDaysISO, todayISO } from "@/lib/dates";
import { retrieveKnowledge } from "@/lib/knowledge/retrieve";
import { forecast, measure, toTotals, weekEnding, type Measure, type Period, type TotalsRow } from "@/lib/skills/metrics";
import type { Outcome } from "@/lib/skills/outcome";
import { liveGenerate, mockGenerate, runCycle, targetEnvironment, type Source, type ToolLog } from "./cycle";
import { allowedChanges, MIN_GAP, type Answer, type Change, type PreviousTrial } from "./rules";

/** أدوات العرض (محاكاة النموذج وأسبوع المتابعة) لا تعمل في إنتاج Vercel مهما كانت الإعدادات. */
export const skillDemoMode = () => process.env.SKILL_DEMO_MODE === "true" && process.env.VERCEL_ENV !== "production";

export type PlanRow = {
  id: string; student_skill_id: string; status: InterventionStatus; version: number; environment: ObservationEnvironment;
  change: Change; hypothesis: string; action: string; knowledge: Source[]; baseline: Measure; review_days: number;
  teacher_approved_by: string | null; family_accepted_by: string | null; decision_note: string | null;
  started_on: string | null; review_date: string | null; outcome: Outcome | null;
};
export type RunRow = {
  id: string; status: "question" | "answered" | "drafted" | "closed"; source: "gemini" | "mock"; evidence: Measure;
  question: string; answer: Answer | null; answered_by: string | null; answered_at: string | null; tools: ToolLog[]; created_at: string;
};
const PLAN_COLUMNS = "id, student_skill_id, status, version, environment, change, hypothesis, action, knowledge, baseline, review_days, teacher_approved_by, family_accepted_by, decision_note, started_on, review_date, outcome";
const RUN_COLUMNS = "id, status, source, evidence, question, answer, answered_by, answered_at, tools, created_at";

function must<T>({ data, error }: { data: T; error: { message: string; code?: string } | null }): T {
  if (error) throw new Error("db " + (error.code ?? ""));
  return data;
}

export async function readMeasure(db: SupabaseClient, skillId: string, period: Period): Promise<Measure> {
  const rows = must(await db.rpc("skill_totals", { p_skill: skillId, p_from: period.from, p_to: period.to }));
  return measure(period, toTotals((rows ?? []) as TotalsRow[]));
}

export async function loadPlans(db: SupabaseClient, skillId: string) {
  const plans = (must(await db.from("intervention_plans").select(PLAN_COLUMNS).eq("student_skill_id", skillId)
    .order("created_at", { ascending: false }).limit(10)) ?? []) as unknown as PlanRow[];
  return {
    open: plans.find(p => p.status !== "rejected" && p.status !== "completed") ?? null,
    closed: plans.find(p => p.status === "rejected" || p.status === "completed") ?? null,
    completed: plans.find(p => p.status === "completed") ?? null,
  };
}

/** أيام المتابعة تبدأ بعد يوم التفعيل، فلا تختلط بقياس ما قبل التجربة. */
export const trialPeriod = (p: PlanRow): Period => ({ from: addDaysISO(p.started_on!, 1), to: p.review_date! });

const currentWeek = (completed: PlanRow | null) =>
  weekEnding(todayISO(), completed?.review_date ? addDaysISO(completed.review_date, 1) : null);

export type SkillState = {
  current: Measure; trial: boolean; forecast: ProgressForecast[];
  plan: PlanRow | null; completed: PlanRow | null; latestRun: RunRow | null;
};

/** حالة المهارة بصلاحيات صاحب الجلسة. الأسرة لا تصلها تشغيلات الوكيل ولا المسودات (RLS). */
export async function loadSkillState(db: SupabaseClient, skillId: string): Promise<SkillState> {
  const [plans, runs] = await Promise.all([
    loadPlans(db, skillId),
    db.from("agent_runs").select(RUN_COLUMNS).eq("student_skill_id", skillId).order("created_at", { ascending: false }).limit(1),
  ]);
  const trial = plans.open?.status === "active";
  const period = trial ? trialPeriod(plans.open!) : currentWeek(plans.completed);
  const before = { from: addDaysISO(period.from, -7), to: addDaysISO(period.from, -1) };
  const [current, previous] = await Promise.all([
    readMeasure(db, skillId, period),
    trial || plans.completed ? null : readMeasure(db, skillId, before),
  ]);
  return {
    current, trial, forecast: previous ? forecast(previous, current, trial) : [],
    plan: plans.open, completed: plans.completed, latestRun: ((must(runs) ?? []) as unknown as RunRow[])[0] ?? null,
  };
}

export type AnalyzeResult = { ok: true } | { ok: false; message: string; offline?: boolean };
const DAY = 86_400_000;

/**
 * خطوة واحدة للوكيل بطلب المعلم: سؤال للأسرة، أو مسودة بعد إجابتها.
 * db عميل المعلم (RLS تتحقق من العلاقة)، وadmin للكتابة فقط بعد ذلك التحقق.
 */
export async function advanceAgent(db: SupabaseClient, admin: SupabaseClient, teacherId: string, skillId: string, simulate: boolean): Promise<AnalyzeResult> {
  const skill = must(await db.from("student_skills").select("id, name, students!inner(need_type)")
    .eq("id", skillId).eq("is_active", true).maybeSingle<{ id: string; name: string; students: { need_type: string } }>());
  if (!skill) return { ok: false, message: "هذه المهارة غير متاحة." };

  const [plans, runs] = await Promise.all([
    loadPlans(db, skillId),
    db.from("agent_runs").select(RUN_COLUMNS).eq("student_skill_id", skillId).order("created_at", { ascending: false }).limit(1),
  ]);
  if (plans.open) return { ok: true };
  const latest = ((must(runs) ?? []) as unknown as RunRow[])[0] ?? null;
  const recent = (iso: string | null) => !!iso && Date.now() - Date.parse(iso) < 7 * DAY;
  if (latest?.status === "question") {
    if (recent(latest.created_at)) return { ok: true };
    must(await admin.from("agent_runs").update({ status: "closed" }).eq("id", latest.id).eq("status", "question"));
  }

  const resume = latest?.status === "answered" ? latest : null;
  const evidence = resume?.evidence ?? await readMeasure(db, skillId, currentWeek(plans.completed));
  if (!evidence.enough) return { ok: false, message: "نحتاج ملاحظات إضافية قبل التحليل." };
  if (Math.abs(evidence.gap.points!) < MIN_GAP) return { ok: false, message: "الأداء متقارب بين المدرسة والبيت، ولا حاجة إلى تجربة الآن." };

  const closed = plans.closed;
  const previous: PreviousTrial | null = closed && {
    change: closed.change, environment: closed.environment, status: closed.status as "rejected" | "completed", verdict: closed.outcome?.verdict ?? null,
  };
  // إجابة الأسرة صالحة أسبوعًا، فلا نكرر السؤال نفسه بعد رفض مسودة
  const known = resume ?? (latest?.status === "drafted" && recent(latest.answered_at) ? latest : null);
  const answer = known?.answer ?? null;
  const tools: ToolLog[] = [
    { name: "check_data", result: "البيانات كافية" },
    { name: "calculate_generalization_gap", result: `${Math.round(Math.abs(evidence.gap.points!))} نقطة` },
  ];

  let result: Awaited<ReturnType<typeof runCycle>>;
  try {
    const allowed = answer ? allowedChanges(answer, targetEnvironment(evidence), previous) : [];
    const { model, generate } = simulate ? { model: "mock", generate: mockGenerate(answer, allowed) } : liveGenerate();
    result = await runCycle({
      skillName: skill.name, evidence, answer, previous,
      search: q => retrieveKnowledge(db, q, skill.students.need_type, 2),
    }, model, generate);
  } catch (error) {
    // لا نسجل نص الخطأ، فقد يحمل عنوان الطلب
    console.error("[agent] cycle failed", (error as { status?: number })?.status ?? (error as Error)?.name);
    return { ok: false, offline: true, message: "خدمة الوكيل غير متاحة الآن. القياس والتسجيل مستمران، ويمكنك المحاولة لاحقًا." };
  }

  const source = simulate ? "mock" : "gemini";
  const log = [...tools, ...result.tools];
  let runId = resume?.id;
  if (!runId) {
    const input_key = createHash("sha256").update(JSON.stringify([evidence.totals, closed?.id ?? null])).digest("hex");
    const question = result.kind === "question" ? result.question : known!.question;
    const created = await admin.from("agent_runs").insert({
      student_skill_id: skillId, created_by: teacherId, input_key, source, evidence, question, tools: log, previous_plan_id: closed?.id ?? null,
      status: answer ? "answered" : "question",
      ...(answer ? { answer, answered_by: known!.answered_by, answered_at: known!.answered_at } : {}),
    }).select("id").single();
    if (created.error?.code === "23505") return { ok: true }; // سبقنا طلب مماثل
    runId = must(created)!.id as string;
  }
  if (result.kind === "plan") {
    const { environment, change, hypothesis, action, knowledge } = result;
    const saved = await admin.from("intervention_plans").insert({
      student_skill_id: skillId, run_id: runId, environment, change, hypothesis, action, knowledge, baseline: evidence,
    });
    if (saved.error && saved.error.code !== "23505") must(saved);
    if (!saved.error) must(await admin.from("agent_runs").update({ status: "drafted", source, tools: log }).eq("id", runId));
  }
  return { ok: true };
}
