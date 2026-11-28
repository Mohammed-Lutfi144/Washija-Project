import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BookOpenCheck, CheckCheck, NotebookPen, Users } from "lucide-react";
import { resetTeacherPassword, setTeacherActive, transferStudents } from "@/app/actions/school";
import { AdminAccountRow, type AdminAccount } from "@/components/admin-school-controls";
import { BackLink } from "@/components/back-link";
import { WeeklyDocumentationChart } from "@/components/charts/school-charts";
import { StatsUnavailable } from "@/components/stats-unavailable";
import { TransferPanel } from "@/components/transfer-panel";
import { Card } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { formatArabicDate } from "@/lib/dates";
import { loadDashboard, loadStudentsStatus, loadTeacherStats, pct } from "@/lib/school/data";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "أداء المعلم — وَشيجة" };

export default async function TeacherDetailPage({ params }: PageProps<"/school/teachers/[id]">) {
  const profile = await requireRole("school_admin");
  const { id } = await params;
  const supabase = await createClient();

  // كل الاستعلامات بالتوازي عبر RLS (مدير المدرسة يرى مدرسته فقط)؛ النتائج لا تُعرض إلا بعد التحقق أدناه
  const [{ data: teacher }, dash, stats, students, { data: others }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, username, is_active, must_change_password, role, school_id").eq("id", id).maybeSingle(),
    loadDashboard(supabase, id),
    loadTeacherStats(supabase, id),
    loadStudentsStatus(supabase),
    supabase.from("profiles").select("id, full_name").eq("role", "teacher").eq("school_id", profile.school_id!).eq("is_active", true).neq("id", id).order("full_name"),
  ]);
  // معلم مدرسة أخرى (أو ليس معلمًا) = 404
  if (!teacher || teacher.role !== "teacher" || teacher.school_id !== profile.school_id) notFound();
  const st = stats.data?.[0];
  const mine = (students.data ?? []).filter((s) => s.teacher_id === id);

  return (
    <div className="space-y-6">
      <BackLink href="/school/teachers">المعلمون</BackLink>
      <ul>
        <AdminAccountRow a={teacher as AdminAccount} reset={resetTeacherPassword} setActive={setTeacherActive} />
      </ul>

      {!dash.available || !st ? (
        <StatsUnavailable />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: "الطلاب", value: `${st.students}`, icon: Users },
              { label: "معدل التوثيق", value: pct(st.documentation_rate), icon: NotebookPen },
              { label: "قراءة الأهل", value: pct(st.read_rate), icon: BookOpenCheck },
              { label: "تنفيذ الأنشطة", value: pct(st.completion_rate), icon: CheckCheck },
            ].map((t) => (
              <Card key={t.label} className="p-4">
                <t.icon className="h-5 w-5 text-primary" aria-hidden />
                <p className="mt-2 text-2xl font-bold tabular-nums">{t.value}</p>
                <p className="text-sm text-muted">{t.label}</p>
              </Card>
            ))}
          </div>
          <p className="text-sm text-muted">آخر توثيق: {st.last_log ? formatArabicDate(st.last_log) : "لا يوجد بعد"} · آخر 14 يومًا دراسيًا</p>
          {dash.data && <WeeklyDocumentationChart weekly={dash.data.weekly} />}

          <section>
            <h2 className="mb-3 text-lg font-semibold">طلابه</h2>
            {mine.length ? (
              <ul className="grid gap-2 sm:grid-cols-2">
                {mine.map((s) => (
                  <li key={s.id} className="rounded-2xl border border-border bg-surface px-4 py-3">
                    <p className="font-medium">{s.full_name}</p>
                    <p className="text-sm text-muted">
                      {s.need_type} · وُثّق {s.documented_14} من {s.expected_14} يومًا{!s.has_guardian ? " · لم ينضم ولي الأمر" : ""}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted">لا يوجد طلاب مع هذا المعلم.</p>
            )}
          </section>

          <TransferPanel students={mine.map((s) => ({ id: s.id, full_name: s.full_name }))} targets={others ?? []} action={transferStudents.bind(null, id)} />
        </>
      )}
      <p className="text-xs text-muted">لا يُحذف معلم عليه طلاب؛ يمكن إيقافه ونقل طلابه إلى معلم آخر.</p>
    </div>
  );
}
