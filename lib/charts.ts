import type { BehaviorPoint, WeekResponses } from "@/components/charts/student-charts";
import { formatArabicDate } from "@/lib/dates";

export type ChartLog = {
  log_date: string;
  behavior_score: number | null;
  home_activities: { activity_responses: { status: "done" | "partial" | "not_done"; reasons: string[] } | null }[];
};

const dm = (iso: string) => formatArabicDate(iso, { day: "numeric", month: "short" });

/** بيانات الرسوم (القسم 6.7) من سجلات مرتبة تصاعديًا — دالة نقية. */
export function buildChartData(logs: ChartLog[]) {
  const behavior: BehaviorPoint[] = logs.map((l) => ({ date: l.log_date, label: dm(l.log_date), score: l.behavior_score }));

  const weeks = new Map<string, WeekResponses>();
  const reasons = new Map<string, number>();
  let done = 0;
  let answered = 0;
  for (const l of logs) {
    const r = l.home_activities[0]?.activity_responses;
    if (!r) continue;
    answered++;
    if (r.status === "done") done++;
    const d = new Date(`${l.log_date}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - d.getUTCDay());
    const key = d.toISOString().slice(0, 10);
    const w = weeks.get(key) ?? { week: dm(key), done: 0, partial: 0, not_done: 0 };
    w[r.status]++;
    weeks.set(key, w);
    if (r.status !== "done") r.reasons.forEach((x) => reasons.set(x, (reasons.get(x) ?? 0) + 1));
  }

  return {
    behavior,
    weeks: [...weeks.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, w]) => w),
    reasons: [...reasons.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([reason, count]) => ({ reason, count })),
    donePct: answered ? Math.round((done / answered) * 100) : null,
    answered,
  };
}
