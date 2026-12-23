import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { demoGuard } from "@/lib/agent/demo-quota";
import { AIError, callJSON } from "@/lib/ai/gemini";
import { buildPatternsPrompt, type PatternScope } from "@/lib/ai/prompts/patterns";
import { patternsSchema, type PatternsOutput } from "@/lib/ai/schemas";
import { addDaysISO, formatArabicDate, todayISO } from "@/lib/dates";

/**
 * تحليل الأنماط (القسم 6.6) بعميل الخدمة: ثلاثة مستويات بحد أدنى للبيانات،
 * أدلة إلزامية يُتحقق منها برمجيًا، منع التكرار، والارتقاء إلى «نمط دائم».
 * كل الأنماط الجديدة تبدأ pending ولا يراها الأهل قبل اعتماد المعلم.
 */

export const SCOPES: PatternScope[] = ["weekly", "biweekly", "longterm"];

const STATUS_AR = { done: "تم", partial: "جزئيًا", not_done: "لم يتم" } as const;

type LogRow = {
  id: string;
  log_date: string;
  learned_today: string;
  behavior_notes: string;
  behavior_score: number | null;
  strengths_today: string | null;
  teacher_notes: string | null;
  home_activities: { title: string; activity_responses: { status: keyof typeof STATUS_AR; reasons: string[]; note: string | null } | null }[];
};

type Existing = {
  id: string;
  scope: PatternScope;
  category: string;
  title: string;
  status: string;
  evidence: { date: string; log_id: string; quote: string }[];
  first_seen: string | null;
  last_seen: string | null;
  occurrences: number | null;
  confidence: number | null;
  is_persistent: boolean;
};

export type ScopeResult =
  | { scope: PatternScope; status: "ok"; logs: number; created: number; updated: number; rejected: number }
  | { scope: PatternScope; status: "skipped"; logs: number; reason: string }
  | { scope: PatternScope; status: "failed"; logs: number; reason: string };

// ---------------------------------------------------------------------------
// أدوات نصية: تطبيع عربي بسيط للمقارنة (يماثل ar_normalize في القاعدة)
// ---------------------------------------------------------------------------

export function normalizeAr(t: string): string {
  return t
    .replace(/[ً-ْٰـ]/g, "")
    .replace(/(^|[^ء-يa-zA-Z])(وال|بال|كال|فال|لل|ال)([ء-ي]{2,})/g, "$1$3")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[^ء-يa-zA-Z0-9\s]/g, " ");
}

const tokens = (t: string) => new Set(normalizeAr(t).split(/\s+/).filter((w) => w.length >= 3));

/** تشابه العناوين (Jaccard على الكلمات المطبّعة). */
export function titleSimilarity(a: string, b: string): number {
  const A = tokens(a);
  const B = tokens(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  A.forEach((w) => B.has(w) && inter++);
  return inter / (A.size + B.size - inter);
}

/** هل الاقتباس مأخوذ فعلًا من نص السجل؟ (≥ 60% من كلماته موجودة فيه) */
function quoteMatches(quote: string, log: LogRow): boolean {
  const q = tokens(quote);
  if (!q.size) return false;
  const a = log.home_activities[0];
  const r = a?.activity_responses;
  const hay = tokens(
    [log.learned_today, log.behavior_notes, log.strengths_today, log.teacher_notes, a?.title, r?.note, ...(r?.reasons ?? []), r ? STATUS_AR[r.status] : ""]
      .filter(Boolean)
      .join(" "),
  );
  let hit = 0;
  q.forEach((w) => hay.has(w) && hit++);
  return hit / q.size >= 0.6;
}

const weekKey = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  return d.toISOString().slice(0, 10);
};

function logLine(l: LogRow) {
  const a = l.home_activities[0];
  const r = a?.activity_responses;
  return [
    `${l.log_date} (${formatArabicDate(l.log_date, { weekday: "long" })})`,
    l.learned_today,
    `${l.behavior_notes}${l.behavior_score ? ` (${l.behavior_score}/5)` : ""}`,
    l.strengths_today ?? "—",
    l.teacher_notes ?? "—",
    a?.title ?? "—",
    r ? `${STATUS_AR[r.status]}${r.reasons.length ? ` (${r.reasons.join("، ")})` : ""}${r.note ? ` «${r.note}»` : ""}` : a ? "لا استجابة" : "—",
  ].join(" | ");
}

/** متوسط درجة السلوك لكل يوم من أيام الأسبوع (حقيقة محسوبة تساعد النموذج على رؤية أنماط الأيام). */
function weekdayStats(logs: LogRow[]): string {
  const days = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  const acc = new Map<number, number[]>();
  for (const l of logs) {
    if (l.behavior_score == null) continue;
    const d = new Date(`${l.log_date}T00:00:00Z`).getUTCDay();
    acc.set(d, [...(acc.get(d) ?? []), l.behavior_score]);
  }
  return [...acc.entries()]
    .sort(([a], [b]) => a - b)
    .map(([d, v]) => `${days[d]}: ${(v.reduce((x, y) => x + y, 0) / v.length).toFixed(1)}/5 (${v.length} أيام)`)
    .join("، ");
}

// ---------------------------------------------------------------------------
// الحدود الدنيا للبيانات لكل مستوى
// ---------------------------------------------------------------------------

export function periodFor(scope: PatternScope, today: string, enrollment: string) {
  if (scope === "weekly") return { start: addDaysISO(today, -7), end: today, min: 4 };
  if (scope === "biweekly") return { start: addDaysISO(today, -14), end: today, min: 6 };
  return { start: enrollment, end: today, min: 20 };
}

function eligible(scope: PatternScope, logs: LogRow[]): string | null {
  const { min } = { weekly: { min: 4 }, biweekly: { min: 6 }, longterm: { min: 20 } }[scope];
  if (logs.length < min) return `بيانات غير كافية (${logs.length} من ${min} سجلات على الأقل)`;
  if (scope === "longterm") {
    const span = (Date.parse(logs.at(-1)!.log_date) - Date.parse(logs[0].log_date)) / 864e5;
    if (span <= 28) return "المتابعة أقصر من 4 أسابيع";
  }
  return null;
}

// ---------------------------------------------------------------------------

export async function analyzeScope(
  admin: SupabaseClient,
  studentId: string,
  scope: PatternScope,
  today = todayISO(),
): Promise<ScopeResult> {
  const { data: s } = await admin.from("students").select("full_name, need_type, enrollment_date, school_id").eq("id", studentId).single();
  if (!s) return { scope, status: "failed", logs: 0, reason: "student_not_found" };

  const p = periodFor(scope, today, s.enrollment_date);
  const { data: logsData } = await admin
    .from("daily_logs")
    .select("id, log_date, learned_today, behavior_notes, behavior_score, strengths_today, teacher_notes, home_activities(title, activity_responses(status, reasons, note))")
    .eq("student_id", studentId)
    .gte("log_date", p.start)
    .lte("log_date", p.end)
    .order("log_date", { ascending: true })
    .returns<LogRow[]>();
  const logs = logsData ?? [];

  const why = eligible(scope, logs);
  if (why) return { scope, status: "skipped", logs: logs.length, reason: why };

  const { data: existingData } = await admin
    .from("patterns")
    .select("id, scope, category, title, status, evidence, first_seen, last_seen, occurrences, confidence, is_persistent")
    .eq("student_id", studentId)
    .returns<Existing[]>();
  const existing = existingData ?? [];

  let out: PatternsOutput;
  try {
    out = await callJSON(
      `patterns:${scope}`,
      buildPatternsPrompt({
        name: s.full_name,
        need_type: s.need_type,
        scope,
        periodStart: logs[0].log_date,
        periodEnd: logs.at(-1)!.log_date,
        enrollmentDate: s.enrollment_date,
        logLines: logs.map(logLine).join("\n"),
        weekdayStats: scope === "weekly" ? undefined : weekdayStats(logs),
        existing: existing.map(({ id, category, title, status }) => ({ id, category, title, status })),
      }),
      patternsSchema,
      { temperature: 0.3, timeoutMs: 60_000, before: demoGuard(s.school_id) },
    );
  } catch (err) {
    return { scope, status: "failed", logs: logs.length, reason: err instanceof AIError ? err.kind : "error" };
  }

  const byDate = new Map(logs.map((l) => [l.log_date, l]));
  let created = 0;
  let updated = 0;
  let rejected = 0;

  for (const cand of out.patterns) {
    // الأدلة: تاريخ موجود في الفترة + اقتباس من نص ذلك السجل؛ بلا ≥ 3 أدلة صالحة يُرفض النمط
    const seen = new Set<string>();
    const evidence = cand.evidence
      .filter((e) => {
        const log = byDate.get(e.date);
        if (!log || seen.has(e.date) || !quoteMatches(e.quote, log)) return false;
        seen.add(e.date);
        return true;
      })
      .map((e) => ({ date: e.date, log_id: byDate.get(e.date)!.id, quote: e.quote }));
    if (evidence.length < 3) {
      rejected++;
      continue;
    }

    const dates = evidence.map((e) => e.date).sort();
    const weeks = new Set(dates.map(weekKey)).size;
    // نمط دائم منذ البداية: ≥ 3 أسابيع مختلفة و ≥ 40% من سجلات الفترة الطويلة
    const persistentNow = scope === "longterm" && weeks >= 3 && evidence.length >= 0.4 * logs.length;

    // منع التكرار: المعرّف الذي أعاده النموذج، أو نمط بنفس الفئة وعنوان متقارب
    const match =
      existing.find((e) => e.id === cand.existing_id && e.category === cand.category) ??
      existing.find((e) => e.category === cand.category && titleSimilarity(e.title, cand.title) >= 0.4);

    if (match) {
      if (match.status === "rejected") {
        rejected++;
        continue;
      }
      const merged = [...match.evidence];
      for (const e of evidence) if (!merged.some((m) => m.date === e.date)) merged.push(e);
      merged.sort((a, b) => a.date.localeCompare(b.date));
      const patch = {
        evidence: merged.slice(-40),
        first_seen: [match.first_seen, dates[0]].filter(Boolean).sort()[0],
        last_seen: [match.last_seen, dates.at(-1)].filter(Boolean).sort().at(-1),
        occurrences: (match.occurrences ?? 1) + 1,
        confidence: Math.max(match.confidence ?? 0, cand.confidence),
        // نمط يستمر عبر مستويات متعددة يرتقي إلى «دائم»
        is_persistent: match.is_persistent || persistentNow || match.scope !== scope,
      };
      const { error } = await admin.from("patterns").update(patch).eq("id", match.id);
      if (!error) {
        updated++;
        Object.assign(match, patch);
      }
      continue;
    }

    const row = {
      student_id: studentId,
      scope,
      category: cand.category,
      title: cand.title,
      description: cand.description,
      evidence,
      confidence: Math.round(cand.confidence * 100) / 100,
      is_persistent: persistentNow,
      first_seen: dates[0],
      last_seen: dates.at(-1),
      occurrences: 1,
      status: "pending",
      period_start: logs[0].log_date,
      period_end: logs.at(-1)!.log_date,
    };
    const { data: ins, error } = await admin.from("patterns").insert(row).select("id").single();
    if (!error && ins) {
      created++;
      existing.push({ ...row, id: ins.id } as Existing);
    }
  }

  await admin.from("pattern_runs").insert({ student_id: studentId, scope, logs_count: logs.length });
  return { scope, status: "ok", logs: logs.length, created, updated, rejected };
}

/**
 * «حلّل الآن»: المستويات الثلاثة بالتتابع من الأوسع إلى الأضيق (طويل المدى ← نصف شهري ← أسبوعي):
 * الأوسع يرى كل البيانات فيكتشف الأنماط الثابتة أولًا، ثم يؤكدها الأضيق (فترتقي إلى «دائم») أو يضيف أنماطًا قصيرة.
 * النتائج تُعاد بترتيب العرض (أسبوعي، نصف شهري، طويل المدى).
 */
export async function analyzeAllScopes(admin: SupabaseClient, studentId: string, today = todayISO()): Promise<ScopeResult[]> {
  const results: ScopeResult[] = [];
  for (const scope of [...SCOPES].reverse()) results.push(await analyzeScope(admin, studentId, scope, today));
  return results.reverse();
}

/** هل يستحق المستوى التشغيل في المهمة اليومية؟ (حسب آخر تشغيل في pattern_runs) */
export function dueScopes(today: string, lastRuns: Partial<Record<PatternScope, string>>): PatternScope[] {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay(); // 4 = الخميس
  const daysSince = (iso?: string) => (iso ? (Date.parse(today) - Date.parse(iso.slice(0, 10))) / 864e5 : Infinity);
  const due: PatternScope[] = [];
  if (weekday === 4 && daysSince(lastRuns.weekly) >= 6) due.push("weekly");
  if (daysSince(lastRuns.biweekly) >= 14) due.push("biweekly");
  if ((today.endsWith("-01") || daysSince(lastRuns.longterm) >= 31) && daysSince(lastRuns.longterm) >= 25) due.push("longterm");
  return due;
}
