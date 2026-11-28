import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { BookOpenCheck, CheckCheck, GraduationCap, HeartHandshake, NotebookPen, School, UserRoundX, Users } from "lucide-react";
import { ResponsesDistribution, WeeklyDocumentationChart } from "@/components/charts/school-charts";
import { SchoolTeachersSummary } from "@/components/school-teachers-summary";
import { DashboardBodySkeleton, HeadingSkeleton } from "@/components/skeletons";
import { StatsUnavailable } from "@/components/stats-unavailable";
import { Card } from "@/components/ui/card";
import { countNoun, STUDENTS } from "@/lib/arabic";
import { requireRole } from "@/lib/auth";
import { loadDashboard, loadStudentsStatus, loadTeacherStats, pct, type StudentStatus, type TeacherStat } from "@/lib/school/data";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "لوحة المدرسة — وَشيجة" };

/** «يحتاجون انتباهًا»: لغة لطيفة تدفع للمتابعة لا للّوم. */
function attentionItems(teachers: TeacherStat[], students: StudentStatus[]) {
  const items: { key: string; text: string; href: string }[] = [];
  for (const t of teachers) {
    if (!t.is_active && t.students > 0) items.push({ key: `off-${t.teacher_id}`, text: `${t.full_name} موقوف ومعه ${countNoun(t.students, STUDENTS)}؛ يمكن نقلهم إلى معلم آخر.`, href: `/school/teachers/${t.teacher_id}` });
    else if (t.must_change_password) items.push({ key: `new-${t.teacher_id}`, text: `${t.full_name} لم يدخل إلى حسابه بعد؛ ربما يحتاج بيانات الدخول مرة أخرى.`, href: `/school/teachers/${t.teacher_id}` });
    else if (t.students > 0 && t.documentation_rate !== null && t.documentation_rate < 0.6)
      items.push({ key: `doc-${t.teacher_id}`, text: `قد يحتاج ${t.full_name} إلى دعم في التوثيق اليومي (${pct(t.documentation_rate)} خلال أسبوعين).`, href: `/school/teachers/${t.teacher_id}` });
  }
  const quiet = students.filter((s) => s.expected_14 > 0 && s.documented_14 === 0);
  for (const s of quiet.slice(0, 5)) items.push({ key: `st-${s.id}`, text: `لم يُوثَّق يوم ${s.full_name} خلال الأسبوعين الماضيين.`, href: `/school/teachers/${s.teacher_id}` });
  if (quiet.length > 5) items.push({ key: "st-more", text: `و${countNoun(quiet.length - 5, STUDENTS)} آخرون بلا توثيق حديث.`, href: "/school/students" });
  const noParent = students.filter((s) => !s.has_guardian);
  if (noParent.length) items.push({ key: "parents", text: noParent.length === 1 ? `ولي أمر ${noParent[0].full_name} لم ينضم بعد؛ يمكن للمعلم إرسال رابط دعوة.` : `${countNoun(noParent.length, STUDENTS)} لم ينضم أولياء أمورهم بعد؛ يمكن للمعلم إرسال رابط دعوة.`, href: "/school/students" });
  return items;
}

export default async function SchoolHome() {
  const profile = await requireRole("school_admin");
  // العنوان والإحصاءات يُبثّان منفصلين: العنوان سريع، والإحصاءات (دوال التجميع) أبطأ
  return (
    <div className="space-y-6">
      <Suspense fallback={<HeadingSkeleton />}>
        <SchoolHeader schoolId={profile.school_id!} name={profile.full_name} />
      </Suspense>
      <Suspense fallback={<DashboardBodySkeleton />}>
        <SchoolDashboard schoolId={profile.school_id!} />
      </Suspense>
    </div>
  );
}

async function SchoolHeader({ schoolId, name }: { schoolId: string; name: string }) {
  const supabase = await createClient();
  const { data: school } = await supabase.from("schools").select("name").eq("id", schoolId).single();
  return (
    <div className="flex items-center gap-3">
      <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-primary">
        <School className="h-6 w-6" aria-hidden />
      </span>
      <div>
        <h1 className="text-2xl font-bold">{school?.name}</h1>
        <p className="text-sm text-muted">أهلًا {name}. أرقام مجمّعة لآخر 14 يومًا دراسيًا حتى أمس.</p>
      </div>
    </div>
  );
}

async function SchoolDashboard({ schoolId }: { schoolId: string }) {
  const supabase = await createClient();
  const [dash, teachers, students] = await Promise.all([loadDashboard(supabase), loadTeacherStats(supabase), loadStudentsStatus(supabase)]);
  const d = dash.data;

  if (!dash.available || !d) {
    const [{ data: names }, { count }] = await Promise.all([
      supabase.rpc("school_students"),
      supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "teacher").eq("school_id", schoolId),
    ]);
    return (
      <div className="space-y-6">
        <StatsUnavailable />
        <div className="grid grid-cols-2 gap-3">
          <Card className="p-4"><GraduationCap className="h-5 w-5 text-primary" aria-hidden /><p className="mt-2 text-2xl font-bold">{count ?? 0}</p><p className="text-sm text-muted">معلمون</p></Card>
          <Card className="p-4"><Users className="h-5 w-5 text-sky" aria-hidden /><p className="mt-2 text-2xl font-bold">{(names as unknown[] | null)?.length ?? 0}</p><p className="text-sm text-muted">طلاب</p></Card>
        </div>
      </div>
    );
  }

  const tiles = [
    { label: "المعلمون", value: `${d.active_teachers}`, sub: d.teachers > d.active_teachers ? `${d.teachers - d.active_teachers} موقوف` : undefined, icon: GraduationCap, href: "/school/teachers" },
    { label: "الطلاب", value: `${d.students}`, icon: Users, href: "/school/students" },
    { label: "معدل التوثيق", value: pct(d.documentation_rate), sub: `${d.documented_days} من ${d.expected_days} يومًا`, icon: NotebookPen },
    { label: "تنفيذ الأنشطة", value: pct(d.completion_rate), sub: "تم + نصف الجزئي", icon: CheckCheck },
    { label: "قراءة الأهل للتقارير", value: pct(d.read_rate), sub: `${d.reports_sent} تقريرًا`, icon: BookOpenCheck },
    { label: "طلاب بلا توثيق", value: `${d.students_without_logs}`, sub: "منذ 3 أيام دراسية فأكثر", icon: UserRoundX },
    { label: "أولياء أمور لم ينضموا", value: `${d.parents_not_joined}`, icon: HeartHandshake },
  ];
  const attention = attentionItems(teachers.data ?? [], students.data ?? []);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {tiles.map((t) => {
          const body = (
            <Card className="h-full p-4">
              <t.icon className="h-5 w-5 text-primary" aria-hidden />
              <p className="mt-2 text-2xl font-bold tabular-nums">{t.value}</p>
              <p className="text-sm">{t.label}</p>
              {t.sub && <p className="text-xs text-muted">{t.sub}</p>}
            </Card>
          );
          return t.href ? <Link key={t.label} href={t.href} className="rounded-2xl hover:opacity-90">{body}</Link> : <div key={t.label}>{body}</div>;
        })}
      </div>

      <section aria-labelledby="attention-h">
        <h2 id="attention-h" className="mb-3 text-lg font-semibold">يحتاجون انتباهًا</h2>
        {attention.length ? (
          <ul className="space-y-2">
            {attention.map((a) => (
              <li key={a.key}>
                <Link href={a.href} className="surface-tint block rounded-2xl border border-accent/30 bg-accent-soft p-4 leading-relaxed hover:border-accent">
                  {a.text}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Card className="text-muted">كل شيء يسير بانتظام. أحسنتم!</Card>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <WeeklyDocumentationChart weekly={d.weekly} />
        <ResponsesDistribution a={d.activities} />
      </div>

      <SchoolTeachersSummary rows={teachers.data ?? []} />
    </div>
  );
}
