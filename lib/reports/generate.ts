import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { demoGuard } from "@/lib/agent/demo-quota";
import { AIError, callJSON } from "@/lib/ai/gemini";
import { buildReportPrompt } from "@/lib/ai/prompts/report";
import { reportSchema } from "@/lib/ai/schemas";
import { ageInYears } from "@/lib/dates";
import { buildFallbackReport } from "./fallback";
import type { ReportContent } from "./types";

export type GeneratedReport = { content: ReportContent; source: "ai" | "fallback" };

type LogForReport = {
  id: string;
  student_id: string;
  learned_today: string;
  behavior_notes: string;
  strengths_today: string | null;
  teacher_notes: string | null;
  students: { full_name: string; birth_date: string; need_type: string; communication_mode: string | null; interests: string | null; school_id: string | null };
  home_activities: { title: string; goal: string | null; instructions: string; duration_minutes: number | null }[];
};

/**
 * يولّد تقرير الأهل لسجل يومي ويحفظه (القسم 6.3):
 * الذكاء أولًا (مع إعادة محاولة داخل callJSON)، ثم التقرير الاحتياطي من كتابة المعلم.
 * يعمل بصلاحيات العميل الممرَّر، فتُطبَّق RLS (المعلم لا يولّد إلا لطلابه).
 */
export async function generateReportForLog(supabase: SupabaseClient, logId: string): Promise<GeneratedReport | null> {
  const { data: log } = await supabase
    .from("daily_logs")
    .select(
      "id, student_id, learned_today, behavior_notes, strengths_today, teacher_notes, students(full_name, birth_date, need_type, communication_mode, interests, school_id), home_activities(title, goal, instructions, duration_minutes)",
    )
    .eq("id", logId)
    .maybeSingle<LogForReport>();
  if (!log) return null;

  const s = log.students;
  const activity = log.home_activities[0] ?? null;

  let result: GeneratedReport;
  try {
    const content = await callJSON(
      "report",
      buildReportPrompt({
        name: s.full_name,
        age: ageInYears(s.birth_date),
        need_type: s.need_type,
        communication_mode: s.communication_mode,
        interests: s.interests,
        learned_today: log.learned_today,
        behavior_notes: log.behavior_notes,
        strengths_today: log.strengths_today,
        teacher_notes: log.teacher_notes,
        activity,
      }),
      reportSchema,
      { temperature: 0.35, before: demoGuard(s.school_id) },
    );
    // المدة والعنوان من المعلم مصدر الحقيقة؛ لا نسمح للنموذج بتغييرهما
    if (activity) {
      content.activity.title = activity.title;
      content.activity.duration_minutes = activity.duration_minutes;
    }
    result = { content, source: "ai" };
  } catch (err) {
    if (!(err instanceof AIError)) throw err;
    result = {
      source: "fallback",
      content: buildFallbackReport({
        studentName: s.full_name,
        learned_today: log.learned_today,
        behavior_notes: log.behavior_notes,
        strengths_today: log.strengths_today,
        teacher_notes: log.teacher_notes,
        activity,
      }),
    };
  }

  const { error } = await supabase.from("reports").upsert(
    { log_id: log.id, student_id: log.student_id, content: result.content, source: result.source, sent_at: new Date().toISOString(), read_at: null },
    { onConflict: "log_id" },
  );
  if (error) throw new Error("report_save_failed");
  return result;
}
