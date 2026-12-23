import { ObservationPanel } from "@/components/skills/observation-panel";
import { skillAgentEnabled } from "@/lib/agent/enabled";
import { Suspense } from "react";
import { CalendarHeart } from "lucide-react";
import { saveActivityResponse } from "@/app/actions/responses";
import { MarkRead } from "@/components/mark-read";
import { ActivityCard, DaySummaryCard, EncouragementNote } from "@/components/report-view";
import { ResponseCard, type ExistingResponse } from "@/components/response-card";
import { Card } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { formatArabicDate, todayISO } from "@/lib/dates";
import { getChild } from "@/lib/parent";
import type { ReportContent } from "@/lib/reports/types";
import { createClient } from "@/lib/supabase/server";

type Latest = {
  log_date: string;
  reports: { id: string; content: ReportContent; read_at: string | null } | null;
  home_activities: {
    id: string;
    title: string;
    youtube_id: string | null;
    activity_responses: (NonNullable<ExistingResponse> & { created_at: string }) | null;
  }[];
};

export default async function ParentHome() {
  const [profile, child] = await Promise.all([requireRole("parent"), getChild()]);
  const supabase = await createClient();
  const today = todayISO();

  // أحدث يوم وصل فيه تقرير
  const { data: latest } = await supabase
    .from("daily_logs")
    .select("log_date, reports!inner(id, content, read_at), home_activities(id, title, youtube_id, activity_responses(status, reasons, child_reaction, note, created_at))")
    .eq("student_id", child.id)
    .order("log_date", { ascending: false })
    .limit(1)
    .maybeSingle<Latest>();

  const report = latest?.reports;
  const activity = latest?.home_activities[0];
  const resp = activity?.activity_responses ?? null;
  const isToday = latest?.log_date === today;
  const editable = !resp || todayISO(new Date(resp.created_at)) === today;

  return (
    <div className="space-y-4">
      <Card tone="primary">
        <p className="flex items-center gap-1 text-sm text-primary-ink">
          <CalendarHeart className="h-4 w-4" aria-hidden />
          {formatArabicDate(today)}
        </p>
        <h1 className="mt-1 text-2xl font-bold">أهلًا {profile.full_name}</h1>
        <p className="mt-1 text-muted">
          {report
            ? isToday
              ? `وصل تقرير ${child.full_name} لهذا اليوم.`
              : `آخر تقرير لـ${child.full_name} كان يوم ${formatArabicDate(latest!.log_date, { weekday: "long" })}.`
            : `هنا تتابعون يوم ${child.full_name} في المركز.`}
        </p>
      </Card>

      {skillAgentEnabled() && (
        <Suspense fallback={null}>
          <ObservationPanel studentId={child.id} environment="home" />
        </Suspense>
      )}

      {report && latest ? (
        <>
          <MarkRead reportId={report.id} alreadyRead={!!report.read_at} />
          <DaySummaryCard
            content={report.content}
            studentName={child.full_name}
            dateLabel={isToday ? "اليوم" : formatArabicDate(latest.log_date)}
          />
          <ActivityCard content={report.content} youtubeId={activity?.youtube_id ?? null} />
          {activity && (
            <ResponseCard
              activityTitle={activity.title}
              existing={resp ? { status: resp.status, reasons: resp.reasons, child_reaction: resp.child_reaction, note: resp.note } : null}
              editable={editable}
              action={saveActivityResponse.bind(null, activity.id)}
            />
          )}
          <EncouragementNote text={report.content.encouragement} />
        </>
      ) : (
        <Card>
          <p className="text-muted">لم يصل تقرير بعد. سيظهر هنا فور إرساله من المعلم.</p>
        </Card>
      )}
    </div>
  );
}
