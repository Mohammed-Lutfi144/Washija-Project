"use server";

import { requireRole } from "@/lib/auth";
import { todayISO } from "@/lib/dates";
import { buildFallbackReport } from "@/lib/reports/fallback";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors, logSchema } from "@/lib/validation";
import { extractYouTubeId } from "@/lib/youtube";

export type LogFormState =
  | { ok: true; logId: string }
  | { ok?: false; error?: string; fields?: Record<string, string> }
  | null;

/**
 * يحفظ توثيق اليوم ونشاطه المنزلي (إنشاء أو تعديل)، ثم يجهّز تقرير الأهل.
 * المرحلة 3: التقرير احتياطي مبني من كتابة المعلم؛ المرحلة 4 تستبدله بالتوليد الذكي.
 */
export async function saveDailyLog(studentId: string, _: LogFormState, formData: FormData): Promise<LogFormState> {
  const profile = await requireRole("teacher");
  const parsed = logSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "راجع الحقول المحددة.", fields: fieldErrors(parsed.error) };
  const v = parsed.data;

  const youtubeId = v.youtube_url ? extractYouTubeId(v.youtube_url) : null;
  if (v.youtube_url && !youtubeId) {
    return { error: "راجع الحقول المحددة.", fields: { youtube_url: "رابط يوتيوب غير صالح. استخدم رابط فيديو من youtube.com أو youtu.be." } };
  }

  const supabase = await createClient();
  const { data: student } = await supabase.from("students").select("id, full_name").eq("id", studentId).maybeSingle();
  if (!student) return { error: "لم نجد هذا الطالب ضمن طلابك." };

  const { data: log, error: logError } = await supabase
    .from("daily_logs")
    .upsert(
      {
        student_id: studentId,
        teacher_id: profile.id,
        log_date: todayISO(),
        learned_today: v.learned_today,
        behavior_notes: v.behavior_notes,
        behavior_score: v.behavior_score,
        strengths_today: v.strengths_today,
        teacher_notes: v.teacher_notes,
      },
      { onConflict: "student_id,log_date" },
    )
    .select("id")
    .single();
  if (logError || !log) return { error: "تعذّر حفظ التوثيق الآن، حاول مرة أخرى. ما كتبته محفوظ في هذه الصفحة." };

  // النشاط المنزلي: نشاط واحد لكل سجل
  const { data: existing } = await supabase.from("home_activities").select("id").eq("log_id", log.id).maybeSingle();
  const activity = v.activity_title && v.activity_instructions
    ? {
        title: v.activity_title,
        goal: v.activity_goal,
        instructions: v.activity_instructions,
        duration_minutes: v.activity_duration,
        youtube_url: youtubeId ? v.youtube_url : null,
        youtube_id: youtubeId,
      }
    : null;

  const activityResult = activity
    ? existing
      ? await supabase.from("home_activities").update(activity).eq("id", existing.id)
      : await supabase.from("home_activities").insert({ ...activity, log_id: log.id, student_id: studentId })
    : existing
      ? await supabase.from("home_activities").delete().eq("id", existing.id)
      : { error: null };
  if (activityResult.error) return { error: "حُفظ التوثيق لكن تعذّر حفظ النشاط المنزلي، حاول مرة أخرى." };

  const content = buildFallbackReport({
    studentName: student.full_name,
    learned_today: v.learned_today,
    behavior_notes: v.behavior_notes,
    strengths_today: v.strengths_today,
    teacher_notes: v.teacher_notes,
    activity: activity && { ...activity, instructions: activity.instructions },
  });
  const { error: reportError } = await supabase.from("reports").upsert(
    { log_id: log.id, student_id: studentId, content, source: "fallback", sent_at: new Date().toISOString(), read_at: null },
    { onConflict: "log_id" },
  );
  if (reportError) return { error: "حُفظ التوثيق لكن تعذّر إرسال التقرير، حاول مرة أخرى." };

  return { ok: true, logId: log.id };
}
