import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { InterventionStatus, ObservationEnvironment } from "@/lib/contracts/agent";
import { addDaysISO, todayISO } from "@/lib/dates";
import { retrieveKnowledge } from "@/lib/knowledge/retrieve";
import { forecast, measure, type Forecast, toTotals, weekEnding, type Measure, type Period, type TotalsRow } from "@/lib/skills/metrics";
import type { SkillText } from "@/lib/skills/catalog";
import type { Outcome } from "@/lib/skills/outcome";
import { budgetedModel } from "./budget";
import { AGENT_DEMO } from "./demo-accounts";
import { limitedModel } from "./demo-quota";
import { runAgent, type Memory, type Metrics, type RunSource, type Source, type Step, type Trigger } from "./core";
import { geminiModel, mockModel, type Model } from "./model";
import { NO_REPLY_DAYS, type Answer, type Bi, type Change } from "./rules";

/**
 * على Vercel يُستخدم مفتاح التطبيق. خارجها لا يُستخدم إلا مفتاح التطوير، فلا يستهلك الاختبار المحلي حصة الموقع.
 * null يعني أن الوكيل يكمل بالقواعد الحتمية.
 */
function currentModel(): Model | null {
  if (!process.env.VERCEL && process.env.SKILL_AGENT_MODEL === "mock") return mockModel(Number(process.env.SKILL_AGENT_MOCK_MS) || 0);
  if (!process.env.VERCEL) return budgetedModel();
  const { GEMINI_API_KEY: key, GEMINI_MODEL: name } = process.env;
  return key && name ? geminiModel(key, name) : null;
}

export type PlanRow = {
  id: string; student_skill_id: string; run_id: string; status: InterventionStatus; version: number; environment: ObservationEnvironment;
  change: Change; hypothesis: Bi; action: Bi; knowledge: Source[]; baseline: Measure; review_days: number;
  teacher_approved_by: string | null; family_accepted_by: string | null; decision_note: string | null;
  started_on: string | null; review_date: string | null; outcome: Outcome | null; completed_at: string | null; created_at: string;
};
export type RunStatus = "running" | "question" | "answered" | "drafted" | "no_action" | "handed" | "reviewed" | "closed" | "failed";
export type DueTrigger = Extract<Trigger, "family_answer" | "no_reply" | "review_due" | "trial_ended">;
export type RunRow = {
  id: string; student_skill_id: string; trigger: Trigger | "scheduled"; due: DueTrigger | null; status: RunStatus; source: RunSource | null; reason: string | null;
  evidence: Measure | null; question: Bi | null; answer: Answer | null; answer_note: string | null;
  steps: Step[]; metrics: Metrics | null; parent_run_id: string | null; created_at: string; started_at: string;
};
const PLAN_COLUMNS = "id, student_skill_id, run_id, status, version, environment, change, hypothesis, action, knowledge, baseline, review_days, teacher_approved_by, family_accepted_by, decision_note, started_on, review_date, outcome, completed_at, created_at";
export const RUN_COLUMNS = "id, student_skill_id, trigger, due, status, source, reason, evidence, question, answer, answer_note, steps, metrics, parent_run_id, created_at, started_at";
/** ما يكفي dueTrigger، دون أدلة أو نصوص. */
export const STATE_COLUMNS = { run: "id, trigger, due, status, parent_run_id, created_at, started_at", plan: "id, status, review_date, created_at" };

function must<T>({ data, error }: { data: T; error: { message: string; code?: string } | null }): T {
  if (error) throw new Error("db " + (error.code ?? ""));
  return data;
}
const DAY = 86_400_000;
/** أيام قبول الملاحظات المتأخرة بعد موعد المراجعة. */
const LATE_DAYS = 7;
const STALE_MS = 60_000;
/** تشغيلات لكل مستخدم في الدقيقة، محسوبة من القاعدة فتسري على كل نسخ الخادم. */
export const MAX_RUNS_PER_MINUTE = 8;
const within = (iso: string, ms: number) => Date.now() - Date.parse(iso) < ms;
const isClosed = (p: PlanRow) => p.status === "rejected" || p.status === "completed";

export async function readMeasure(db: SupabaseClient, skillId: string, period: Period, scheduled = false): Promise<Measure> {
  return measure(period, toTotals((must(await db.rpc(scheduled ? "skill_totals_scheduled" : "skill_totals", { p_skill: skillId, p_from: period.from, p_to: period.to })) ?? []) as TotalsRow[]));
}
export async function loadPlans(db: SupabaseClient, skillId: string): Promise<PlanRow[]> {
  return (must(await db.from("intervention_plans").select(PLAN_COLUMNS).eq("student_skill_id", skillId)
    .order("created_at", { ascending: false }).limit(10)) ?? []) as unknown as PlanRow[];
}
export async function loadRuns(db: SupabaseClient, skillId: string, limit = 10): Promise<RunRow[]> {
  return ((must(await db.from("agent_runs").select(RUN_COLUMNS).eq("student_skill_id", skillId)
    .order("created_at", { ascending: false }).limit(limit)) ?? []) as unknown as RunRow[])
    // خادم توقف في منتصف تشغيل: يظهر متوقفًا مع زر إعادة، ولا يبقى «يعمل الآن» إلى الأبد
    .map(r => r.status === "running" && !within(r.started_at, STALE_MS) ? { ...r, status: "failed" as const } : r);
}

/** أيام المتابعة تبدأ بعد يوم التفعيل، فلا تختلط بقياس ما قبل التجربة. */
function trialPeriod(p: PlanRow): Period {
  // ملاحظات متأخرة تُقبل حتى أسبوع بعد الموعد، فلا تعلق التجربة عند نقص البيانات
  const limit = addDaysISO(p.review_date!, LATE_DAYS), today = todayISO();
  const late = today < limit ? today : limit;
  return { from: addDaysISO(p.started_on!, 1), to: late > p.review_date! ? late : p.review_date! };
}
function currentPeriod(plans: PlanRow[]): { period: Period; trial: PlanRow | null; completed: PlanRow | null } {
  const trial = plans.find(p => p.status === "active") ?? null;
  const completed = plans.find(p => p.status === "completed") ?? null;
  return { trial, completed, period: trial ? trialPeriod(trial) : weekEnding(todayISO(), completed?.review_date ? addDaysISO(completed.review_date, 1) : null) };
}

/** خطوة حان موعدها يلتقطها الفحص المجدول: إجابة لم تُعالَج، أو أسرة لم ترد، أو موعد مراجعة، أو تجربة انتهت مدتها دون بيانات كافية. */
export type Due = { trigger: DueTrigger; key: string };
export function dueTrigger(plans: PlanRow[], runs: RunRow[]): Due | null {
  if (runs.some(r => r.status === "running" && within(r.started_at, STALE_MS))) return null;
  const open = plans.find(p => !isClosed(p));
  const done = (key: Trigger, parent?: string) => runs.some(r => (r.due ?? r.trigger) === key && r.status !== "failed" && r.status !== "running" && (!parent || r.parent_run_id === parent));
  if (open) {
    const today = todayISO();
    if (open.status !== "active" || open.review_date! > today) return null;
    if (today <= addDaysISO(open.review_date!, LATE_DAYS)) return { trigger: "review_due", key: `${open.id}:${today}` };
    return done("trial_ended") && runs.find(r => (r.due ?? r.trigger) === "trial_ended")!.created_at > open.created_at ? null : { trigger: "trial_ended", key: open.id };
  }
  const q = runs.find(r => r.status === "answered" || r.status === "question");
  if (q?.status === "answered" && !done("family_answer", q.id) && !plans.some(p => p.created_at > q.created_at)) return { trigger: "family_answer", key: q.id };
  if (q?.status === "question" && !within(q.created_at, NO_REPLY_DAYS * DAY)) return { trigger: "no_reply", key: q.id };
  return null;
}

export type SkillState = { current: Measure; trial: boolean; forecast: Forecast[]; plan: PlanRow | null; latestPlan: PlanRow | null; completed: PlanRow | null; runs: RunRow[]; due: Due | null };
/** حالة المهارة بصلاحيات صاحب الجلسة. الأسرة لا تصلها تشغيلات الوكيل ولا المسودات (RLS). */
export async function loadSkillState(db: SupabaseClient, skillId: string): Promise<SkillState> {
  const [plans, runs] = await Promise.all([loadPlans(db, skillId), loadRuns(db, skillId)]);
  const { period, trial, completed } = currentPeriod(plans);
  const [current, previous] = await Promise.all([
    readMeasure(db, skillId, period),
    trial || completed ? null : readMeasure(db, skillId, { from: addDaysISO(period.from, -7), to: addDaysISO(period.from, -1) }),
  ]);
  return { current, trial: !!trial, forecast: previous ? forecast(previous, current, !!trial) : [], plan: plans.find(p => !isClosed(p)) ?? null, latestPlan: plans[0] ?? null, completed, runs, due: dueTrigger(plans, runs) };
}

export type BoardSkill = SkillText & { id: string; student_id: string; student: { full_name: string }; plans: PlanRow[]; runs: RunRow[] };
/** لوحة المعلمة: مهارات طلابها (RLS) مع تشغيلات أسبوعين وخططها، بأربعة استعلامات مهما كان عدد الطلاب. */
export async function loadTeacherBoard(db: SupabaseClient): Promise<{ skills: BoardSkill[]; unassigned: { id: string; full_name: string }[] }> {
  const since = new Date(Date.now() - 14 * DAY).toISOString();
  const [students, skills, runs, plans] = await Promise.all([
    db.from("students").select("id, full_name").order("full_name"),
    db.from("student_skills").select("id, student_id, skill_key, name, definition, student:students!inner(full_name)").eq("is_active", true).order("created_at"),
    db.from("agent_runs").select(RUN_COLUMNS).gte("created_at", since).order("created_at", { ascending: false }).limit(200),
    db.from("intervention_plans").select(PLAN_COLUMNS).or(`created_at.gte.${since},status.eq.active`).order("created_at", { ascending: false }).limit(200),
  ]);
  const allRuns = must(runs) as unknown as RunRow[], allPlans = must(plans) as unknown as PlanRow[];
  const assigned = must(skills) as unknown as Omit<BoardSkill, "plans" | "runs">[];
  const unassigned = must(students)!.filter(s => !assigned.some(a => a.student_id === s.id));
  return { unassigned, skills: assigned.map(s => ({ ...s, runs: allRuns.filter(r => r.student_skill_id === s.id), plans: allPlans.filter(p => p.student_skill_id === s.id) })) };
}

type Actor = { id: string };
export type SkillRef = SkillText & { id: string; goal_percent: number; student_id: string; students: { full_name: string; need_type: string; school_id: string | null } };
/** RLS هي التي تقرر إن كانت المهارة تخص صاحب الجلسة. */
export async function authorizeSkill(db: SupabaseClient, skillId: string): Promise<SkillRef | null> {
  return must(await db.from("student_skills").select("id, skill_key, name, definition, goal_percent, student_id, students!inner(full_name, need_type, school_id)")
    .eq("id", skillId).eq("is_active", true).maybeSingle<SkillRef>());
}

/** آخر تشغيل إن توقف، بمفتاحه الأصلي كي تعيده startRun نفسه لا تشغيلًا ثانيًا. */
export async function failedRun(admin: SupabaseClient, skillId: string): Promise<{ trigger: Trigger; key: string } | null> {
  const [last] = await loadRuns(admin, skillId, 1);
  if (last?.status !== "failed") return null;
  const { input_key } = must(await admin.from("agent_runs").select("input_key").eq("id", last.id).single<{ input_key: string }>())!;
  const at = input_key.indexOf(":");
  return { trigger: input_key.slice(0, at) as Trigger, key: input_key.slice(at + 1) };
}

export type Started = { runId: string | null; limited?: boolean; execute?: () => Promise<void> };

/**
 * يسجّل التشغيل فورًا ويعيد دالة التنفيذ ليشغّلها المستدعي داخل after().
 * db عميل صاحب الحدث: بيانات الطفل تُقرأ بصلاحياته. admin يكتب سجل الوكيل، ويقرأه لهذه المهارة وحدها بعد التحقق من العلاقة.
 */
export async function startRun(db: SupabaseClient, admin: SupabaseClient, actor: Actor, skillId: string, trigger: Trigger, eventKey: string, { wait = true, scheduled = false } = {}): Promise<Started> {
  const [skill, recent] = await Promise.all([
    authorizeSkill(db, skillId),
    admin.from("agent_runs").select("id", { count: "exact", head: true }).eq("created_by", actor.id).gte("started_at", new Date(Date.now() - 60_000).toISOString()),
  ]);
  if (!skill) return { runId: null };
  must(recent);
  // الفحص المجدول محدود بمهلته وبمفتاح لكل حدث، ولا يستهلك حد المعلمة
  if (!scheduled && (recent.count ?? 0) >= MAX_RUNS_PER_MINUTE) return { runId: null, limited: true };

  const now = () => new Date().toISOString();
  // خادم توقف في منتصف تشغيل: يُحرَّر المكان بعد دقيقة
  must(await admin.from("agent_runs").update({ status: "failed", finished_at: now() }).eq("student_skill_id", skillId).eq("status", "running").lt("started_at", new Date(Date.now() - STALE_MS).toISOString()));

  const input_key = `${trigger}:${eventKey}`;
  let run = await admin.from("agent_runs").insert({ student_skill_id: skillId, created_by: actor.id, trigger: scheduled ? "scheduled" : trigger, due: scheduled ? trigger : null, input_key }).select("id, started_at").maybeSingle<{ id: string; started_at: string }>();
  if (run.error?.code === "23505") {
    const existing = must(await admin.from("agent_runs").select("id, status").eq("student_skill_id", skillId).eq("input_key", input_key).maybeSingle<{ id: string; status: RunStatus }>());
    if (existing?.status !== "failed") {
      // ملاحظة وصلت أثناء تشغيل آخر: ينتظر حدثها دوره كي لا يضيع
      if (!existing && wait) {
        const busy = must(await admin.from("agent_runs").select("id").eq("student_skill_id", skillId).eq("status", "running").maybeSingle<{ id: string }>());
        return { runId: busy?.id ?? null, execute: async () => {
          for (let i = 0; i < 30; i++) {
            await new Promise(r => setTimeout(r, 1_000));
            const next = await startRun(db, admin, actor, skillId, trigger, eventKey, { wait: false, scheduled });
            if (next.execute) return next.execute();
          }
        } };
      }
      const busy = existing ?? must(await admin.from("agent_runs").select("id").eq("student_skill_id", skillId).eq("status", "running").maybeSingle<{ id: string }>());
      return { runId: busy?.id ?? null };
    }
    run = await admin.from("agent_runs").update({ status: "running", finished_at: null, started_at: now(), steps: [] }).eq("id", existing.id).eq("status", "failed").select("id, started_at").maybeSingle();
    if (run.error?.code === "23505") return { runId: null };
  }
  const row = must(run);
  if (!row) return { runId: null };
  return { runId: row.id, execute: () => execute(db, admin, skill, row.id, trigger, scheduled) };
}

async function execute(db: SupabaseClient, admin: SupabaseClient, skill: SkillRef, runId: string, trigger: Trigger, scheduled: boolean) {
  const update = (values: Record<string, unknown>) => admin.from("agent_runs").update(values).eq("id", runId).eq("status", "running");
  // كتابة الخطوات متسلسلة ولا تؤخر التنفيذ
  const base = currentModel(), model = base && skill.students.school_id === AGENT_DEMO.school.id ? limitedModel(base, admin) : base;
  let writes: Promise<unknown> = Promise.resolve();
  try {
    const plansNow = loadPlans(admin, skill.id);
    const runsNow = loadRuns(admin, skill.id, 20);
    const totals = plansNow.then(plans => readMeasure(db, skill.id, currentPeriod(plans).period, scheduled));
    // يُنتظران داخل النواة. نمنع تحذير الرفض غير المعالج إن فشل أحدهما أولًا
    totals.catch(() => {});
    runsNow.catch(() => {});
    let questionRun: RunRow | null = null, active: PlanRow | null = null;

    const loadMemory = async (): Promise<Memory> => {
      const [plans, runs] = await Promise.all([plansNow, runsNow]);
      const completed = plans.find(p => p.status === "completed");
      const open = plans.find(p => !isClosed(p)) ?? null;
      active = open?.status === "active" ? open : null;
      const previousRun = runs.find(r => r.id !== runId);
      // طلب المعلمة بعد الإحالة يعني أنها قرأت الملاحظة وحكمت عليها
      const reviewed = trigger === "teacher_request" && previousRun?.status === "handed";
      questionRun = runs.find(r => (r.status === "question" || r.status === "answered") && r.evidence && (!completed || r.created_at > completed.completed_at!) && (r.status === "question" || within(r.created_at, 14 * DAY))) ?? null;
      return {
        openPlan: open && { status: open.status, baseline: open.baseline, environment: open.environment },
        question: questionRun && {
          status: questionRun.status === "question" ? "pending" : "answered", answer: questionRun.answer,
          note: reviewed ? null : questionRun.answer_note, evidence: questionRun.evidence!,
        },
        past: plans.filter(p => isClosed(p) && (p.status === "completed" || within(p.created_at, 7 * DAY)))
          .map(p => ({ change: p.change, environment: p.environment, status: p.status as "rejected" | "completed", verdict: p.outcome?.verdict ?? null, note: reviewed ? null : p.decision_note })),
      };
    };

    const result = await runAgent(trigger, {
      readTotals: () => totals, loadMemory,
      search: q => retrieveKnowledge(db, q, skill.students.need_type, 2),
      model, skill, goal: skill.goal_percent, names: [skill.students.full_name],
      onStep: (_, steps) => { writes = writes.then(() => update({ steps }), () => {}); },
    });
    await writes;

    const { decision } = result;
    const q = questionRun as RunRow | null;
    const linked = q && decision.kind !== "ask" ? { question: q.question, answer: result.answer ?? q.answer, answer_note: q.answer_note, parent_run_id: q.id } : {};
    const done = { source: result.source, evidence: result.evidence, steps: result.steps, metrics: result.metrics, finished_at: new Date().toISOString(), ...linked };
    const closePending = () => q?.status === "question"
      ? admin.from("agent_runs").update({ status: "closed" }).eq("id", q.id).eq("status", "question") : null;

    if (decision.kind === "ask") must(await update({ ...done, status: "question", question: decision.question }));
    else if (decision.kind === "propose") {
      const { environment, change, hypothesis, action, knowledge } = decision;
      if (trigger === "no_reply") await closePending();
      const saved = await admin.from("intervention_plans").insert({ student_skill_id: skill.id, run_id: runId, environment, change, hypothesis, action, knowledge, baseline: result.evidence });
      // خطة مفتوحة سبقت هذا التشغيل: لا مسودة ثانية
      if (saved.error?.code === "23505") must(await update({ ...done, status: "no_action", reason: "open_plan" }));
      else { must(saved); must(await update({ ...done, status: "drafted" })); }
    } else if (decision.kind === "review") {
      must(await admin.from("intervention_plans").update({ status: "completed", outcome: decision.outcome, completed_at: new Date().toISOString() }).eq("id", active!.id).eq("status", "active"));
      must(await update({ ...done, status: "reviewed", reason: decision.outcome.verdict }));
    } else must(await update({ ...done, status: decision.kind === "hand" ? "handed" : "no_action", reason: decision.reason }));
  } catch (error) {
    await writes.catch(() => {});
    // الرمز فقط: النص قد يحمل عنوان طلب أو محتوى
    console.error("[agent] run failed", runId, (error as Error)?.name, /^db \w*$/.test((error as Error)?.message ?? "") ? (error as Error).message : "");
    await update({ status: "failed", finished_at: new Date().toISOString() });
  }
}
