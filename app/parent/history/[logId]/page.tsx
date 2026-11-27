import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { saveActivityResponse } from "@/app/actions/responses";
import { BackLink } from "@/components/back-link";
import { MarkRead } from "@/components/mark-read";
import { ActivityCard, DaySummaryCard, EncouragementNote } from "@/components/report-view";
import { ResponseCard, type ExistingResponse } from "@/components/response-card";
import { formatArabicDate, todayISO } from "@/lib/dates";
import { getChild } from "@/lib/parent";
import type { ReportContent } from "@/lib/reports/types";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "تقرير سابق — وَشيجة" };

type Row = {
  log_date: string;
  reports: { id: string; content: ReportContent; read_at: string | null } | null;
  home_activities: {
    id: string;
    title: string;
    youtube_id: string | null;
    activity_responses: (NonNullable<ExistingResponse> & { created_at: string }) | null;
  }[];
};

export default async function ParentReportPage({ params }: PageProps<"/parent/history/[logId]">) {
  const { logId } = await params;
  const child = await getChild();
  const supabase = await createClient();
  // RLS: سجل طفل آخر لا يُعاد أصلًا ← 404
  const { data: row } = await supabase
    .from("daily_logs")
    .select("log_date, reports(id, content, read_at), home_activities(id, title, youtube_id, activity_responses(status, reasons, child_reaction, note, created_at))")
    .eq("id", logId)
    .eq("student_id", child.id)
    .maybeSingle<Row>();
  if (!row?.reports) notFound();

  const activity = row.home_activities[0];
  const resp = activity?.activity_responses ?? null;

  return (
    <div className="space-y-4">
      <BackLink href="/parent/history">التقارير السابقة</BackLink>
      <MarkRead reportId={row.reports.id} alreadyRead={!!row.reports.read_at} />
      <DaySummaryCard content={row.reports.content} studentName={child.full_name} dateLabel={formatArabicDate(row.log_date)} />
      <ActivityCard content={row.reports.content} youtubeId={activity?.youtube_id ?? null} />
      {activity && (
        <ResponseCard
          activityTitle={activity.title}
          existing={resp ? { status: resp.status, reasons: resp.reasons, child_reaction: resp.child_reaction, note: resp.note } : null}
          editable={!resp || todayISO(new Date(resp.created_at)) === todayISO()}
          action={saveActivityResponse.bind(null, activity.id)}
        />
      )}
      <EncouragementNote text={row.reports.content.encouragement} />
    </div>
  );
}
