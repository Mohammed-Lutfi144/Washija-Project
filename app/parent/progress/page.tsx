import type { Metadata } from "next";
import { HeartHandshake, Infinity as InfinityIcon, Lightbulb, Sparkles, Star, TrendingUp } from "lucide-react";
import { BehaviorChart } from "@/components/charts/student-charts";
import { Card } from "@/components/ui/card";
import { buildChartData, type ChartLog } from "@/lib/charts";
import { getChild } from "@/lib/parent";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "التطور — وَشيجة" };

type Approved = {
  id: string;
  category: "strength" | "learning" | "behavior" | "home_engagement";
  title: string;
  description: string;
  is_persistent: boolean;
  evidence: unknown[];
};

const GROUPS: { key: Approved["category"]; title: (n: string) => string; icon: typeof Star; tone: "accent" | "sky" | "primary" | "lavender" }[] = [
  { key: "strength", title: (n) => `اكتشفنا أن ${n} يبدع في`, icon: Star, tone: "accent" },
  { key: "learning", title: () => "في التعلّم", icon: Lightbulb, tone: "sky" },
  { key: "behavior", title: (n) => `ما يساعد ${n}`, icon: Sparkles, tone: "primary" },
  { key: "home_engagement", title: () => "في البيت", icon: HeartHandshake, tone: "lavender" },
];

function encouragement(pct: number) {
  if (pct >= 70) return "أنتم تنفذون معظم الأنشطة، وهذا الالتزام يصنع فرقًا حقيقيًا. أحسنتم!";
  if (pct >= 40) return "تنفذون كثيرًا من الأنشطة رغم انشغالكم. كل نشاط إضافي خطوة مهمة.";
  return "كل نشاط تنفذونه مهم. أخبروا المعلم بما يناسب وقتكم ليقترح أنشطة أقصر.";
}

/** تطور الطفل (القسمان 6.6 و6.7): الأنماط المعتمدة فقط — RLS لا تعيد لولي الأمر غيرها. */
export default async function ProgressPage() {
  const child = await getChild();
  const supabase = await createClient();
  const [{ data: patterns }, { data: logs }] = await Promise.all([
    supabase
      .from("patterns")
      .select("id, category, title, description, is_persistent, evidence")
      .eq("student_id", child.id)
      .eq("status", "approved")
      .order("is_persistent", { ascending: false })
      .returns<Approved[]>(),
    supabase
      .from("daily_logs")
      .select("log_date, behavior_score, home_activities(activity_responses(status, reasons))")
      .eq("student_id", child.id)
      .order("log_date", { ascending: true })
      .returns<ChartLog[]>(),
  ]);
  const charts = buildChartData(logs ?? []);

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-soft text-sky-ink">
          <TrendingUp className="h-6 w-6" aria-hidden />
        </span>
        <div>
          <h1 className="text-2xl font-bold">تطور {child.full_name}</h1>
          <p className="text-sm text-muted">ما لاحظه المعلم واعتمده خلال المتابعة.</p>
        </div>
      </div>

      {patterns?.length ? (
        GROUPS.map((g) => {
          const items = patterns.filter((p) => p.category === g.key);
          if (!items.length) return null;
          return (
            <Card key={g.key} tone={g.tone}>
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <g.icon className="h-5 w-5" aria-hidden />
                {g.title(child.full_name)}
              </h2>
              <ul className="mt-3 space-y-3">
                {items.map((p) => (
                  <li key={p.id} className="rounded-xl bg-surface p-4">
                    <p className="font-semibold">{p.title}</p>
                    <p className="mt-1 leading-relaxed text-muted">{p.description}</p>
                    {p.is_persistent && (
                      <p className="mt-2 inline-flex items-center gap-1 text-sm text-primary-ink">
                        <InfinityIcon className="h-4 w-4" aria-hidden />
                        يتكرر منذ بداية المتابعة
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          );
        })
      ) : (
        <Card>
          <p className="text-muted">سيشارككم المعلم هنا ما يلاحظه من أنماط تميّز وتقدّم لدى {child.full_name} بعد مراجعتها.</p>
        </Card>
      )}

      {charts.donePct !== null && (
        <Card tone="primary" className="flex items-center gap-4">
          <span className="text-4xl font-bold tabular-nums text-primary-ink">{charts.donePct}%</span>
          <span>
            <span className="block font-semibold">من الأنشطة المنزلية نُفذت بالكامل</span>
            <span className="block text-sm text-muted">{encouragement(charts.donePct)}</span>
          </span>
        </Card>
      )}

      {charts.behavior.length > 1 && <BehaviorChart points={charts.behavior} compact />}
    </div>
  );
}
