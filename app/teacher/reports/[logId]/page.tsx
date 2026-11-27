import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CircleCheck, Eye, EyeOff, RefreshCw, Sparkles, TriangleAlert } from "lucide-react";
import { regenerateReport, updateReport } from "@/app/actions/reports";
import { BackLink } from "@/components/back-link";
import { ActivityCard, DaySummaryCard, EncouragementNote } from "@/components/report-view";
import { ReportEditor } from "@/components/report-editor";
import { ResponseBadge } from "@/components/response-badge";
import { SubmitButton } from "@/components/submit-button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { formatArabicDate } from "@/lib/dates";
import type { ReportContent } from "@/lib/reports/types";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "تقرير اليوم — وَشيجة" };

type Row = {
  log_date: string;
  student_id: string;
  students: { full_name: string };
  reports: { content: ReportContent; source: "ai" | "fallback"; read_at: string | null } | null;
  home_activities: {
    youtube_id: string | null;
    activity_responses: { status: "done" | "partial" | "not_done"; reasons: string[]; child_reaction: number | null; note: string | null } | null;
  }[];
};

export default async function TeacherReportPage({ params, searchParams }: PageProps<"/teacher/reports/[logId]">) {
  const { logId } = await params;
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: row } = await supabase
    .from("daily_logs")
    .select("log_date, student_id, students(full_name), reports(content, source, read_at), home_activities(youtube_id, activity_responses(status, reasons, child_reaction, note))")
    .eq("id", logId)
    .maybeSingle<Row>();
  if (!row?.reports) notFound();

  const { content, source, read_at } = row.reports;
  const activity = row.home_activities[0];
  const response = activity?.activity_responses;
  const name = row.students.full_name;
  const regen = typeof sp.regen === "string" ? sp.regen : null;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <BackLink href={`/teacher/students/${row.student_id}`}>ملف {name}</BackLink>

      {(sp.sent || regen) && (
        <p role="status" className="flex items-center gap-2 rounded-xl bg-success-soft px-4 py-3 text-sm text-success-ink">
          <CircleCheck className="h-4 w-4 shrink-0" aria-hidden />
          {regen === "none" ? "تعذّرت إعادة التوليد، بقي التقرير كما هو." : sp.sent ? `أُرسل تقرير ${name} للأهل.` : "أُعيد توليد التقرير وأُرسل للأهل."}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <h1 className="me-auto text-2xl font-bold">تقرير {name}</h1>
        {source === "ai" ? (
          <Badge tone="lavender"><Sparkles className="h-3.5 w-3.5" aria-hidden />صاغه الذكاء من كتابتك</Badge>
        ) : (
          <Badge tone="warning"><TriangleAlert className="h-3.5 w-3.5" aria-hidden />تقرير احتياطي من كتابتك</Badge>
        )}
        {read_at ? (
          <Badge tone="sky"><Eye className="h-3.5 w-3.5" aria-hidden />قرأه الأهل</Badge>
        ) : (
          <Badge><EyeOff className="h-3.5 w-3.5" aria-hidden />لم يُقرأ بعد</Badge>
        )}
      </div>
      {source === "fallback" && (
        <p className="text-sm text-muted">تعذّر الوصول إلى الذكاء الاصطناعي، فوصل للأهل تقرير مبني مباشرة من كتابتك. يمكنك إعادة المحاولة أو تعديل النص.</p>
      )}

      <div className="flex flex-wrap gap-2">
        <ReportEditor content={content} action={updateReport.bind(null, logId)} />
        <form action={regenerateReport.bind(null, logId)}>
          <SubmitButton variant="ghost" pendingText="جارٍ إعادة الكتابة…">
            <RefreshCw className="h-5 w-5" aria-hidden />
            إعادة التوليد
          </SubmitButton>
        </form>
      </div>

      <p className="pt-2 text-sm font-medium text-muted">هكذا يراه الأهل:</p>
      <DaySummaryCard content={content} studentName={name} dateLabel={formatArabicDate(row.log_date)} />
      <ActivityCard content={content} youtubeId={activity?.youtube_id ?? null} />
      <EncouragementNote text={content.encouragement} />

      {activity && (
        <Card>
          <h2 className="mb-2 font-semibold">استجابة الأهل للنشاط</h2>
          <div className="flex flex-wrap items-center gap-2">
            <ResponseBadge status={response?.status} />
            {response?.reasons?.length ? <span className="text-sm text-muted">({response.reasons.join("، ")})</span> : null}
            {response?.child_reaction ? <span className="text-sm text-muted">تفاعل الطفل: {response.child_reaction}/5</span> : null}
          </div>
          {response?.note && <p className="mt-2 text-muted">«{response.note}»</p>}
        </Card>
      )}
    </div>
  );
}
