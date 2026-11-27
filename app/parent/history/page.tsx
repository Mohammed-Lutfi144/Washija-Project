import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, Star } from "lucide-react";
import { ResponseBadge } from "@/components/response-badge";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { formatArabicDate } from "@/lib/dates";
import { getChild } from "@/lib/parent";
import type { ReportContent } from "@/lib/reports/types";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "التقارير السابقة — وَشيجة" };

type Row = {
  id: string;
  log_date: string;
  reports: { content: ReportContent; read_at: string | null } | null;
  home_activities: { activity_responses: { status: "done" | "partial" | "not_done" } | null }[];
};

export default async function ParentHistory() {
  const child = await getChild();
  const supabase = await createClient();
  const { data: rows } = await supabase
    .from("daily_logs")
    .select("id, log_date, reports!inner(content, read_at), home_activities(activity_responses(status))")
    .eq("student_id", child.id)
    .order("log_date", { ascending: false })
    .limit(60)
    .returns<Row[]>();

  return (
    <div>
      <h1 className="text-2xl font-bold">تقارير {child.full_name} السابقة</h1>
      <p className="mt-1 mb-5 text-muted">اضغطوا على أي يوم لقراءة تقريره ونشاطه.</p>
      {rows?.length ? (
        <ul className="space-y-3">
          {rows.map((r) => {
            const c = r.reports!.content;
            const resp = r.home_activities[0]?.activity_responses;
            return (
              <li key={r.id}>
                <Link href={`/parent/history/${r.id}`} className="block rounded-2xl focus-visible:outline-offset-4">
                  <Card className="flex items-center gap-3 p-4 transition-colors hover:border-primary/40 sm:p-5">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{formatArabicDate(r.log_date)}</span>
                        {!r.reports!.read_at && <Badge tone="primary">جديد</Badge>}
                      </div>
                      <p className="mt-1 line-clamp-2 text-sm text-muted">{c.learned}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {c.highlight && (
                          <Badge tone="accent">
                            <Star className="h-3.5 w-3.5" aria-hidden />
                            نجمة اليوم
                          </Badge>
                        )}
                        {r.home_activities.length > 0 && <ResponseBadge status={resp?.status} />}
                      </div>
                    </div>
                    <ChevronLeft className="h-5 w-5 shrink-0 text-muted" aria-hidden />
                  </Card>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <Card>
          <p className="text-muted">لا توجد تقارير سابقة بعد.</p>
        </Card>
      )}
    </div>
  );
}
