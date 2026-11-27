import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { saveDailyLog } from "@/app/actions/logs";
import { BackLink } from "@/components/back-link";
import { LogForm, type LogValues } from "@/components/log-form";
import { Badge } from "@/components/ui/badge";
import { formatArabicDate, todayISO } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "توثيق اليوم — وَشيجة" };

export default async function DailyLogPage({ params }: PageProps<"/teacher/log/[studentId]">) {
  const { studentId } = await params;
  const supabase = await createClient();
  const today = todayISO();

  const [{ data: student }, { data: log }] = await Promise.all([
    supabase.from("students").select("id, full_name").eq("id", studentId).maybeSingle(),
    supabase
      .from("daily_logs")
      .select("learned_today, behavior_notes, behavior_score, strengths_today, teacher_notes, home_activities(title, goal, instructions, duration_minutes, youtube_url)")
      .eq("student_id", studentId)
      .eq("log_date", today)
      .maybeSingle(),
  ]);
  if (!student) notFound();

  const a = log?.home_activities?.[0];
  const initial: LogValues = {
    learned_today: log?.learned_today ?? "",
    behavior_notes: log?.behavior_notes ?? "",
    behavior_score: log?.behavior_score ?? null,
    strengths_today: log?.strengths_today ?? "",
    teacher_notes: log?.teacher_notes ?? "",
    activity_title: a?.title ?? "",
    activity_goal: a?.goal ?? "",
    activity_instructions: a?.instructions ?? "",
    activity_duration: a?.duration_minutes ? String(a.duration_minutes) : "",
    youtube_url: a?.youtube_url ?? "",
  };

  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href={`/teacher/students/${studentId}`}>ملف {student.full_name}</BackLink>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">توثيق يوم {student.full_name}</h1>
        {log && <Badge tone="sky">وضع التعديل</Badge>}
      </div>
      <p className="-mt-4 mb-6 text-muted">{formatArabicDate(today)}</p>
      <LogForm
        studentId={studentId}
        studentName={student.full_name}
        date={today}
        initial={initial}
        isEdit={!!log}
        action={saveDailyLog.bind(null, studentId)}
      />
    </div>
  );
}
