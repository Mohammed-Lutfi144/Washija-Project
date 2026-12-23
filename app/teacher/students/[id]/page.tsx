import { ObservationPanel } from "@/components/skills/observation-panel";
import { skillAgentEnabled } from "@/lib/agent/enabled";
import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCheck, Eye, EyeOff, PenLine, Pencil, PlayCircle } from "lucide-react";
import { analyzeNow, reviewPattern } from "@/app/actions/patterns";
import { AlertList, type AlertRow } from "@/components/alert-list";
import { AnalyzeButton } from "@/components/analyze-button";
import { BackLink } from "@/components/back-link";
import { BehaviorChart, ReasonsChart, WeeklyResponsesChart } from "@/components/charts/student-charts";
import { PatternCard, type PatternView } from "@/components/pattern-card";
import { GuardianStatusCard } from "@/components/guardian-status-card";
import { ChartsSkeleton } from "@/components/skeletons";
import { ResponseBadge } from "@/components/response-badge";
import { buttonClasses } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardTitle } from "@/components/ui/card";
import { buildChartData, type ChartLog } from "@/lib/charts";
import { BEHAVIOR_SCALE } from "@/lib/constants";
import { ageInYears, formatArabicDate, todayISO } from "@/lib/dates";
import { loadGuardianStatus } from "@/lib/guardian-status";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "ملف الطالب — وَشيجة" };
/** إجراء الوكيل قد ينتظر عدة طلبات للنموذج. */
export const maxDuration = 240;

type LogRow = {
  id: string;
  log_date: string;
  learned_today: string;
  behavior_notes: string;
  behavior_score: number | null;
  strengths_today: string | null;
  home_activities: {
    title: string;
    youtube_id: string | null;
    activity_responses: { status: "done" | "partial" | "not_done"; reasons: string[]; note: string | null } | null;
  }[];
  reports: { read_at: string | null } | null;
};

const banners: Record<string, string> = {
  new: "أُضيف الطالب. أرسل رمز الدعوة لولي الأمر ليرتبط بحسابه.",
  saved: "حُفظت التعديلات.",
  sent: "حُفظ توثيق اليوم وأُرسل التقرير للأهل.",
};

/** الرسوم البيانية للطالب: الاستعلام بدأ مع بقية استعلامات الصفحة، ويُنتظر هنا فقط (داخل Suspense). */
async function StudentCharts({ logs }: { logs: PromiseLike<ChartLog[]> }) {
  const charts = buildChartData(await logs);
  if (charts.behavior.length <= 1) return null;
  return (
    <section aria-label="الرسوم البيانية" className="grid gap-4 lg:grid-cols-2">
      <div className="lg:col-span-2">
        <BehaviorChart points={charts.behavior} />
      </div>
      {charts.weeks.length > 0 && <WeeklyResponsesChart weeks={charts.weeks} />}
      <ReasonsChart reasons={charts.reasons} />
    </section>
  );
}

export default async function StudentPage({ params, searchParams }: PageProps<"/teacher/students/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const supabase = await createClient();

  // كل السجلات للرسوم (منذ بداية المتابعة، RLS: طلاب المعلم فقط) — تبدأ الآن وتُبث لاحقًا دون أن تؤخر الصفحة
  const chartLogs = supabase
    .from("daily_logs")
    .select("log_date, behavior_score, home_activities(activity_responses(status, reasons))")
    .eq("student_id", id)
    .order("log_date", { ascending: true })
    .returns<ChartLog[]>()
    .then((r) => r.data ?? []);
  // حالة ولي الأمر (مفتاح الخدمة) تُجلب بالتوازي، ولا تُعرض إلا إن أعادت RLS الطالب أدناه (أي أنه من طلاب المعلم)
  const [{ data: s }, { data: logs }, { data: patterns }, { data: alerts }, guardianStatus] = await Promise.all([
    supabase.from("students").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("daily_logs")
      .select("id, log_date, learned_today, behavior_notes, behavior_score, strengths_today, home_activities(title, youtube_id, activity_responses(status, reasons, note)), reports(read_at)")
      .eq("student_id", id)
      .order("log_date", { ascending: false })
      .limit(14)
      .returns<LogRow[]>(),
    supabase
      .from("patterns")
      .select("id, student_id, scope, category, title, description, evidence, confidence, is_persistent, first_seen, last_seen, occurrences, status, teacher_comment")
      .eq("student_id", id)
      .order("created_at", { ascending: false })
      .returns<PatternView[]>(),
    supabase.from("alerts").select("id, student_id, kind, message, created_at").eq("student_id", id).eq("audience", "teacher").eq("dismissed", false).order("created_at", { ascending: false }).returns<AlertRow[]>(),
    loadGuardianStatus(createAdminClient(), id),
  ]);
  if (!s) notFound();

  const today = todayISO();
  const byStatus = (st: PatternView["status"]) => (patterns ?? []).filter((p) => p.status === st);
  const documentedToday = logs?.[0]?.log_date === today;
  const banner = (["new", "saved", "sent"] as const).find((k) => sp[k]);

  const details: [string, string | null][] = [
    ["نقاط القوة", s.strengths],
    ["الاهتمامات والمعززات", s.interests],
    ["مثيرات الانزعاج", s.triggers],
    ["ملاحظات حسية", s.sensory_notes],
    ["ملاحظات صحية", s.health_notes],
  ];

  return (
    <div className="space-y-6">
      <div>
        <BackLink href="/teacher">طلابي</BackLink>
        {banner && (
          <p role="status" className="mb-4 flex items-center gap-2 rounded-xl bg-success-soft px-4 py-3 text-sm text-success-ink">
            <CheckCheck className="h-4 w-4 shrink-0" aria-hidden />
            {banners[banner]}
          </p>
        )}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold sm:text-3xl">{s.full_name}</h1>
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge tone="primary">{s.need_type}{s.need_level ? ` · ${s.need_level}` : ""}</Badge>
              <Badge>{ageInYears(s.birth_date)} سنوات</Badge>
              {s.communication_mode && <Badge tone="sky">التواصل: {s.communication_mode}</Badge>}
              <Badge>منذ {formatArabicDate(s.enrollment_date, { day: "numeric", month: "long", year: "numeric" })}</Badge>
            </div>
          </div>
          <div className="flex w-full gap-2 sm:w-auto">
            <Link href={`/teacher/log/${id}`} className={buttonClasses({ className: "flex-1 sm:flex-none" })}>
              <PenLine className="h-5 w-5" aria-hidden />
              {documentedToday ? "عدّل توثيق اليوم" : "وثّق اليوم"}
            </Link>
            <Link href={`/teacher/students/${id}/edit`} className={buttonClasses({ variant: "secondary" })} aria-label="تعديل الملف">
              <Pencil className="h-5 w-5" aria-hidden />
              <span className="hidden sm:inline">تعديل الملف</span>
            </Link>
          </div>
        </div>
      </div>

      <GuardianStatusCard studentId={id} guardianName={s.guardian_name} status={guardianStatus} />

      <Card>
        <CardTitle>الملف</CardTitle>
        {s.iep_goals?.length ? (
          <div className="mt-4">
            <p className="text-sm font-medium text-muted">أهداف الخطة الفردية</p>
            <ol className="mt-2 list-inside list-decimal space-y-1">
              {s.iep_goals.map((g: string) => <li key={g}>{g}</li>)}
            </ol>
          </div>
        ) : null}
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          {details.filter(([, v]) => v).map(([k, v]) => (
            <div key={k}>
              <dt className="text-sm font-medium text-muted">{k}</dt>
              <dd className="mt-1">{v}</dd>
            </div>
          ))}
        </dl>
      </Card>

      {alerts?.length ? <AlertList alerts={alerts} linkStudent={false} /> : null}

      {skillAgentEnabled() && (
        <Suspense fallback={null}>
          <ObservationPanel studentId={id} environment="school" />
        </Suspense>
      )}

      <section aria-labelledby="patterns-h" className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="patterns-h" className="text-lg font-semibold">الأنماط</h2>
            <p className="text-sm text-muted">أسبوعي، نصف شهري، وطويل المدى منذ بداية المتابعة. لا يراها الأهل قبل اعتمادك.</p>
          </div>
          <AnalyzeButton action={analyzeNow.bind(null, id)} />
        </div>
        {byStatus("pending").length > 0 && (
          <ul className="space-y-3">
            {byStatus("pending").map((p) => (
              <li key={p.id}><PatternCard p={p} review={reviewPattern} /></li>
            ))}
          </ul>
        )}
        {byStatus("approved").length > 0 && (
          <details className="rounded-2xl border border-border bg-surface p-4" open={!byStatus("pending").length}>
            <summary className="cursor-pointer font-medium">المعتمدة ({byStatus("approved").length})</summary>
            <ul className="mt-3 space-y-3">
              {byStatus("approved").map((p) => (
                <li key={p.id}><PatternCard p={p} review={reviewPattern} /></li>
              ))}
            </ul>
          </details>
        )}
        {byStatus("rejected").length > 0 && (
          <details className="rounded-2xl border border-border bg-surface p-4">
            <summary className="cursor-pointer text-muted">المرفوضة ({byStatus("rejected").length})</summary>
            <ul className="mt-3 space-y-3">
              {byStatus("rejected").map((p) => (
                <li key={p.id}><PatternCard p={p} review={reviewPattern} /></li>
              ))}
            </ul>
          </details>
        )}
        {!patterns?.length && <p className="text-sm text-muted">لا أنماط بعد. اضغط «حلّل الآن» لتحليل السجلات.</p>}
      </section>

      {/* الرسوم تحتاج كل السجلات منذ بداية المتابعة: تُبث منفصلة فلا تؤخر بقية الملف */}
      <Suspense fallback={<ChartsSkeleton />}>
        <StudentCharts logs={chartLogs} />
      </Suspense>

      <section>
        <h2 className="mb-3 text-lg font-semibold">آخر التوثيقات</h2>
        {logs?.length ? (
          <ul className="space-y-3">
            {logs.map((l) => {
              const a = l.home_activities[0];
              const r = a?.activity_responses;
              const scale = BEHAVIOR_SCALE.find((b) => b.value === l.behavior_score);
              return (
                <li key={l.id}>
                  <Card className="p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {l.reports ? (
                        <Link href={`/teacher/reports/${l.id}`} className="font-medium text-primary hover:underline">
                          {formatArabicDate(l.log_date)} · التقرير
                        </Link>
                      ) : (
                        <span className="font-medium">{formatArabicDate(l.log_date)}</span>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        {scale && <span title={`السلوك: ${scale.label}`} aria-label={`السلوك: ${scale.label}`}>{scale.emoji}</span>}
                        {l.reports &&
                          (l.reports.read_at ? (
                            <Badge tone="sky"><Eye className="h-3.5 w-3.5" aria-hidden />قرأه الأهل</Badge>
                          ) : (
                            <Badge><EyeOff className="h-3.5 w-3.5" aria-hidden />لم يُقرأ بعد</Badge>
                          ))}
                      </div>
                    </div>
                    <p className="mt-2 text-sm"><span className="text-muted">تعلّم: </span>{l.learned_today}</p>
                    <p className="mt-1 text-sm"><span className="text-muted">السلوك: </span>{l.behavior_notes}</p>
                    {l.strengths_today && <p className="mt-1 text-sm"><span className="text-accent-ink" aria-hidden>★ </span>{l.strengths_today}</p>}
                    {a && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3 text-sm">
                        <span className="font-medium">{a.title}</span>
                        {a.youtube_id && <PlayCircle className="h-4 w-4 text-primary" aria-label="مع فيديو" />}
                        <ResponseBadge status={r?.status} />
                        {r?.reasons?.length ? <span className="text-muted">({r.reasons.join("، ")})</span> : null}
                        {r?.note && <span className="w-full text-muted">«{r.note}»</span>}
                      </div>
                    )}
                  </Card>
                </li>
              );
            })}
          </ul>
        ) : (
          <Card>
            <p className="text-muted">لا توثيقات بعد. ابدأ بتوثيق اليوم ليصل أول تقرير للأهل.</p>
          </Card>
        )}
      </section>
    </div>
  );
}
