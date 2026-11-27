import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AssistantContext } from "@/lib/ai/prompts/assistant";
import { ageInYears, formatArabicDate } from "@/lib/dates";
import { retrieveKnowledge, type KnowledgeHit } from "@/lib/knowledge/retrieve";

const STATUS_AR = { done: "تم", partial: "جزئيًا", not_done: "لم يتم" } as const;
type Status = keyof typeof STATUS_AR;

type LogRow = {
  id: string;
  log_date: string;
  learned_today: string;
  behavior_notes: string;
  behavior_score: number | null;
  strengths_today: string | null;
  teacher_notes: string | null;
  home_activities: { title: string; activity_responses: { status: Status; reasons: string[]; note: string | null } | null }[];
};

export type LogRef = { id: string; date: string; label: string };

/** «20 نوفمبر» — الصيغة التي يُطلب من النموذج استخدامها، ويُطابَق عليها لاستخراج المصادر. */
export const dayMonth = (iso: string) => formatArabicDate(iso, { day: "numeric", month: "long" });

/** آخر 14 سجلًا تُرسل كاملة؛ ما قبلها يُضغط إلى سطر لكل أسبوع (يقلل زمن الرد مع إبقاء التواريخ). */
const RECENT_FULL = 14;

/** سطر مضغوط لكل أسبوع: المدى، متوسط السلوك، تنفيذ الأنشطة، وأبرز التميز والأيام الصعبة. */
function weeklySummary(older: LogRow[]): string {
  const weeks = new Map<string, LogRow[]>();
  for (const l of older) {
    const d = new Date(`${l.log_date}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - d.getUTCDay()); // بداية الأسبوع (الأحد)
    const key = d.toISOString().slice(0, 10);
    weeks.set(key, [...(weeks.get(key) ?? []), l]);
  }
  const short = (t: string) => (t.length > 60 ? `${t.slice(0, 60)}…` : t);
  return [...weeks.values()]
    .map((w) => {
      const scores = w.map((l) => l.behavior_score).filter((x): x is number => x != null);
      const avg = scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : "—";
      const resps = w.map((l) => l.home_activities[0]?.activity_responses).filter((r) => !!r);
      const done = resps.filter((r) => r.status === "done").length;
      const highlights = w.filter((l) => l.strengths_today).slice(0, 2).map((l) => `${dayMonth(l.log_date)}: ${short(l.strengths_today!)}`);
      const low = w.filter((l) => (l.behavior_score ?? 5) <= 2).slice(0, 2).map((l) => `${dayMonth(l.log_date)}: ${short(l.behavior_notes)}`);
      return [
        `أسبوع ${dayMonth(w[0].log_date)} – ${dayMonth(w.at(-1)!.log_date)} (${w.length} سجلات)`,
        `متوسط السلوك ${avg}/5`,
        `الأنشطة: تم ${done} من ${resps.length}`,
        highlights.length ? `تميّز: ${highlights.join("؛ ")}` : "",
        low.length ? `أيام صعبة: ${low.join("؛ ")}` : "",
      ]
        .filter(Boolean)
        .join(" | ");
    })
    .join("\n");
}

function logLine(l: LogRow) {
  const a = l.home_activities[0];
  const r = a?.activity_responses;
  const resp = r ? `${STATUS_AR[r.status]}${r.reasons.length ? ` (${r.reasons.join("، ")})` : ""}${r.note ? ` «${r.note}»` : ""}` : a ? "لا استجابة" : "—";
  return [
    `${l.log_date} (${formatArabicDate(l.log_date)})`,
    l.learned_today,
    `${l.behavior_notes}${l.behavior_score ? ` (${l.behavior_score}/5)` : ""}`,
    l.strengths_today ?? "—",
    l.teacher_notes ?? "—",
    a?.title ?? "—",
    resp,
  ].join(" | ");
}

/**
 * يبني سياق المساعد بصلاحيات ولي الأمر (RLS): ملف الطفل كاملًا، آخر 14 يومًا كاملة + ملخص أسبوعي
 * لما قبلها منذ بداية المتابعة، الاستجابات، الأنماط المعتمدة فقط، والمعرفة ذات الصلة.
 */
export async function buildAssistantContext(
  supabase: SupabaseClient,
  studentId: string,
  question: string,
  /** إن عُرف نوع الاحتياج مسبقًا يبدأ البحث في المعرفة بالتوازي مع بقية الاستعلامات */
  knownNeedType?: string | null,
): Promise<{ ctx: AssistantContext; logRefs: LogRef[]; knowledge: KnowledgeHit[] }> {
  const early = knownNeedType !== undefined ? retrieveKnowledge(supabase, question, knownNeedType, 4) : null;
  const [{ data: s }, { data: logs }, { data: patterns }] = await Promise.all([
    supabase
      .from("students")
      .select("full_name, birth_date, gender, need_type, need_level, communication_mode, iep_goals, strengths, interests, triggers, sensory_notes, health_notes, enrollment_date")
      .eq("id", studentId)
      .single(),
    supabase
      .from("daily_logs")
      .select("id, log_date, learned_today, behavior_notes, behavior_score, strengths_today, teacher_notes, home_activities(title, activity_responses(status, reasons, note))")
      .eq("student_id", studentId)
      .order("log_date", { ascending: true })
      .returns<LogRow[]>(),
    // RLS تعيد لولي الأمر الأنماط المعتمدة فقط؛ الترشيح هنا تأكيد إضافي
    supabase.from("patterns").select("title, description, category, is_persistent").eq("student_id", studentId).eq("status", "approved"),
  ]);
  if (!s) throw new Error("student_not_found");
  const all = logs ?? [];
  const knowledge = await (early ?? retrieveKnowledge(supabase, question, s.need_type, 4));

  const older = all.slice(0, Math.max(0, all.length - RECENT_FULL));
  const recent = all.slice(-RECENT_FULL);
  const logsCompact = all.length
    ? [
        older.length ? `ملخص أسبوعي لما قبل آخر ${RECENT_FULL} يومًا (منذ بداية المتابعة):\n${weeklySummary(older)}` : "",
        `آخر ${recent.length} يومًا كاملة:\n${recent.map(logLine).join("\n")}`,
      ]
        .filter(Boolean)
        .join("\n\n")
    : "لا توجد سجلات بعد.";

  const resps = all.map((l) => l.home_activities[0]?.activity_responses).filter((r): r is NonNullable<typeof r> => !!r);
  const count = (st: Status) => resps.filter((r) => r.status === st).length;
  const reasons = new Map<string, number>();
  resps.forEach((r) => r.reasons.forEach((x) => reasons.set(x, (reasons.get(x) ?? 0) + 1)));
  const topReasons = [...reasons.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([r, n]) => `${r} (${n})`).join("، ");
  const responsesCompact = resps.length
    ? `من ${resps.length} نشاطًا: تم ${count("done")}، جزئيًا ${count("partial")}، لم يتم ${count("not_done")}.${topReasons ? ` أكثر الأسباب: ${topReasons}.` : ""}`
    : "لا توجد استجابات بعد.";

  const approvedPatterns = patterns?.length
    ? patterns.map((p) => `- ${p.title}: ${p.description}${p.is_persistent ? " (نمط دائم منذ البداية)" : ""}`).join("\n")
    : "لا توجد أنماط معتمدة بعد.";

  const profile = { ...s, age: ageInYears(s.birth_date) };

  return {
    ctx: {
      childName: s.full_name,
      profileJson: JSON.stringify(profile, null, 1),
      logsCompact,
      responsesCompact,
      approvedPatterns,
      knowledge,
    },
    logRefs: all.map((l) => ({ id: l.id, date: l.log_date, label: dayMonth(l.log_date) })),
    knowledge,
  };
}

/** المصادر الفعلية للرد: السجلات التي ذُكر تاريخها، ومقاطع المعرفة التي ذُكرت جهتها. */
const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

/** يلتقط «20 نوفمبر» و«9 و16 و23 نوفمبر» و«2026-11-20» كأزواج (يوم، شهر) دون مطابقة جزئية (2 داخل 22). */
function mentionedDays(reply: string): Set<string> {
  const out = new Set<string>();
  const group = new RegExp(`(?<![0-9])(\\d{1,2}(?:\\s*(?:،|,|و|-|–)\\s*\\d{1,2})*)\\s+(${MONTHS.join("|")})`, "g");
  for (const m of reply.matchAll(group)) {
    const month = MONTHS.indexOf(m[2]) + 1;
    for (const d of m[1].match(/\d{1,2}/g) ?? []) out.add(`${month}-${Number(d)}`);
  }
  for (const m of reply.matchAll(/\b\d{4}-(\d{2})-(\d{2})\b/g)) out.add(`${Number(m[1])}-${Number(m[2])}`);
  return out;
}

export function extractSources(reply: string, logRefs: LogRef[], knowledge: KnowledgeHit[]) {
  const days = mentionedDays(reply);
  const logs = logRefs
    .filter((l) => days.has(`${Number(l.date.slice(5, 7))}-${Number(l.date.slice(8, 10))}`))
    .map((l) => ({ id: l.id, date: l.date }));
  const orgs: [RegExp, RegExp][] = [
    [/الأكاديمية الأمريكية|AAP/, /AAP|الأكاديمية الأمريكية/],
    [/مراكز السيطرة|CDC/, /CDC|مراكز السيطرة/],
    [/المعهد الوطني لصحة الطفل|NICHD/, /NICHD|المعهد الوطني لصحة الطفل/],
    [/منظمة الصحة العالمية|WHO/, /WHO|منظمة الصحة العالمية/],
    [/الجمعية الوطنية للتوحد|National Autistic/, /National Autistic|الجمعية الوطنية للتوحد/],
  ];
  const cited = knowledge.filter((k) => orgs.some(([inReply, inSource]) => inReply.test(reply) && inSource.test(k.source_name ?? "")));
  // مصدر واحد لكل جهة/صفحة حتى لا يتكرر في سطر «استند إلى»
  const seen = new Set<string>();
  const sources = cited
    .filter((k) => {
      const key = k.source_url ?? k.source_name ?? k.topic;
      return seen.has(key) ? false : (seen.add(key), true);
    })
    .map((k) => ({ title: k.title.split(" — ")[0], source_name: k.source_name, source_url: k.source_url }));
  return { logs, knowledge: sources };
}
