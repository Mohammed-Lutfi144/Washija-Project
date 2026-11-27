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

const FULL_LOGS_LIMIT = 150;
const RECENT_WHEN_LONG = 30;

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
 * يبني سياق المساعد بصلاحيات ولي الأمر (RLS): ملف الطفل كاملًا، كل السجلات منذ بداية المتابعة
 * (فوق 150 سجلًا: آخر 30 كاملة + ملخص مضغوط لما قبلها)، الاستجابات، الأنماط المعتمدة فقط، والمعرفة ذات الصلة.
 */
export async function buildAssistantContext(
  supabase: SupabaseClient,
  studentId: string,
  question: string,
): Promise<{ ctx: AssistantContext; logRefs: LogRef[]; knowledge: KnowledgeHit[] }> {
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
  const knowledge = await retrieveKnowledge(supabase, question, s.need_type, 4);

  let logsCompact: string;
  if (all.length > FULL_LOGS_LIMIT) {
    const older = all.slice(0, -RECENT_WHEN_LONG);
    const scores = older.map((l) => l.behavior_score).filter((x): x is number => x != null);
    const avg = scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : "—";
    logsCompact =
      `ملخص ${older.length} سجلًا سابقًا (${older[0].log_date} إلى ${older.at(-1)!.log_date}): متوسط درجة السلوك ${avg}/5.\n` +
      all.slice(-RECENT_WHEN_LONG).map(logLine).join("\n");
  } else {
    logsCompact = all.length ? all.map(logLine).join("\n") : "لا توجد سجلات بعد.";
  }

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
export function extractSources(reply: string, logRefs: LogRef[], knowledge: KnowledgeHit[]) {
  const logs = logRefs.filter((l) => reply.includes(l.label) || reply.includes(l.date)).map((l) => ({ id: l.id, date: l.date }));
  const orgs: [RegExp, RegExp][] = [
    [/الأكاديمية الأمريكية|AAP/, /AAP|الأكاديمية الأمريكية/],
    [/مراكز السيطرة|CDC/, /CDC|مراكز السيطرة/],
    [/المعهد الوطني لصحة الطفل|NICHD/, /NICHD|المعهد الوطني لصحة الطفل/],
    [/منظمة الصحة العالمية|WHO/, /WHO|منظمة الصحة العالمية/],
    [/الجمعية الوطنية للتوحد|National Autistic/, /National Autistic|الجمعية الوطنية للتوحد/],
  ];
  const cited = knowledge.filter((k) => orgs.some(([inReply, inSource]) => inReply.test(reply) && inSource.test(k.source_name ?? "")));
  const seen = new Set<string>();
  const sources = cited
    .filter((k) => (seen.has(k.topic) ? false : (seen.add(k.topic), true)))
    .map((k) => ({ title: k.title.split(" — ")[0], source_name: k.source_name, source_url: k.source_url }));
  return { logs, knowledge: sources };
}
