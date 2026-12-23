import Link from "next/link";
import { Bell, CircleCheck, Eye, EyeOff, PenLine, Sparkles, UserPlus, UserRound } from "lucide-react";
import { AlertList, type AlertRow } from "@/components/alert-list";
import { ResponseBadge } from "@/components/response-badge";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SkillLink } from "@/components/skills/skill-link";
import { skillAgentEnabled } from "@/lib/agent/enabled";
import { requireRole } from "@/lib/auth";
import { addDaysISO, ageInYears, formatArabicDate, todayISO } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

type Status = "done" | "partial" | "not_done";

/** أحدث صف لكل طالب من قائمة مرتبة تنازليًا. */
function latestBy<T extends { student_id: string }>(rows: T[] | null) {
  const m = new Map<string, T>();
  for (const r of rows ?? []) if (!m.has(r.student_id)) m.set(r.student_id, r);
  return m;
}

export default async function TeacherHome() {
  const profile = await requireRole("teacher");
  const supabase = await createClient();
  const today = todayISO();
  const since = addDaysISO(today, -21);

  const [students, todayLogs, reports, activities, pending, alerts] = await Promise.all([
    supabase.from("students").select("id, full_name, need_type, birth_date").order("full_name"),
    supabase.from("daily_logs").select("student_id").eq("log_date", today),
    supabase.from("reports").select("student_id, read_at, sent_at").gte("sent_at", since).order("sent_at", { ascending: false }),
    supabase
      .from("home_activities")
      .select("student_id, created_at, activity_responses(status)")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .returns<{ student_id: string; created_at: string; activity_responses: { status: Status } | null }[]>(),
    supabase.from("patterns").select("id", { count: "exact", head: true }).eq("status", "pending"),
    supabase
      .from("alerts")
      .select("id, student_id, kind, message, created_at, students(full_name)")
      .eq("audience", "teacher")
      .eq("dismissed", false)
      .order("created_at", { ascending: false })
      .limit(20)
      .returns<AlertRow[]>(),
  ]);

  const list = students.data ?? [];
  const documented = new Set((todayLogs.data ?? []).map((l) => l.student_id));
  const lastReport = latestBy(reports.data);
  const lastActivity = latestBy(activities.data);
  const pendingCount = pending.count ?? 0;
  const alertList = alerts.data ?? [];
  const alertCount = alertList.length;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">{formatArabicDate(today)}</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">أهلًا {profile.full_name} 👋</h1>
          <p className="mt-1 text-muted">
            {list.length ? `وُثّق اليوم ${documented.size} من ${list.length} طلاب.` : "ابدأ بإضافة طلابك."}
          </p>
        </div>
        <Link href="/teacher/students/new" className={buttonClasses({ variant: "secondary" })}>
          <UserPlus className="h-5 w-5" aria-hidden />
          إضافة طالب
        </Link>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3">
        <Link href="/teacher/patterns" className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-4 transition-colors hover:border-primary/40">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <Sparkles className="h-5 w-5" aria-hidden />
          </span>
          <span>
            <span className="block text-xl font-bold">{pendingCount}</span>
            <span className="text-sm text-muted">أنماط بانتظار اعتمادك</span>
          </span>
        </Link>
        <a href="#alerts" className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-4 transition-colors hover:border-sky/50">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-sky-soft text-sky">
            <Bell className="h-5 w-5" aria-hidden />
          </span>
          <span>
            <span className="block text-xl font-bold">{alertCount}</span>
            <span className="text-sm text-muted">تنبيهات</span>
          </span>
        </a>
      </div>

      {skillAgentEnabled() && <div className="mt-3"><SkillLink href="/teacher/agent" /></div>}

      {alertCount > 0 && (
        <section id="alerts" aria-label="التنبيهات" className="mt-6 scroll-mt-20">
          <AlertList alerts={alertList} />
        </section>
      )}

      {list.length ? (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {list.map((s) => {
            const isDone = documented.has(s.id);
            const rep = lastReport.get(s.id);
            const act = lastActivity.get(s.id);
            return (
              <li key={s.id}>
                <Card className="flex h-full flex-col gap-4">
                  <Link href={`/teacher/students/${s.id}`} className="flex items-center gap-4 rounded-xl hover:opacity-80">
                    <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
                      <UserRound className="h-6 w-6" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{s.full_name}</span>
                      <span className="block text-sm text-muted">{s.need_type} · {ageInYears(s.birth_date)} سنوات</span>
                    </span>
                  </Link>

                  <div className="flex flex-wrap gap-2 text-xs">
                    {rep &&
                      (rep.read_at ? (
                        <Badge tone="sky"><Eye className="h-3.5 w-3.5" aria-hidden />قرأ الأهل آخر تقرير</Badge>
                      ) : (
                        <Badge><EyeOff className="h-3.5 w-3.5" aria-hidden />آخر تقرير لم يُقرأ</Badge>
                      ))}
                    {act && <ResponseBadge status={act.activity_responses?.status} />}
                  </div>

                  <div className="mt-auto">
                    {isDone ? (
                      <div className="flex items-center justify-between gap-2">
                        <Badge tone="success" className="px-3 py-2 text-sm">
                          <CircleCheck className="h-4 w-4" aria-hidden />
                          وُثّق اليوم
                        </Badge>
                        <Link href={`/teacher/log/${s.id}`} className="text-sm text-primary hover:underline">تعديل</Link>
                      </div>
                    ) : (
                      <Link href={`/teacher/log/${s.id}`} className={buttonClasses({ className: "w-full" })}>
                        <PenLine className="h-5 w-5" aria-hidden />
                        وثّق الآن
                      </Link>
                    )}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      ) : (
        <Card className="mt-6 text-center">
          <p className="text-muted">لا يوجد طلاب بعد.</p>
          <Link href="/teacher/students/new" className={buttonClasses({ className: "mt-4" })}>
            <UserPlus className="h-5 w-5" aria-hidden />
            أضف أول طالب
          </Link>
        </Card>
      )}
    </div>
  );
}
