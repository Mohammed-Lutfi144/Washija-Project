import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Activity, BookOpenCheck, Building2, GraduationCap, HeartHandshake, Users } from "lucide-react";
import { addSchoolAdmin, resetAdminPassword, setAdminActive, setSchoolActive } from "@/app/actions/admin";
import { AddAdminPanel, AdminAccountRow, SchoolStatusControl, type AdminAccount } from "@/components/admin-school-controls";
import { AuditTable } from "@/components/audit-table";
import { BackLink } from "@/components/back-link";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { loadAudit } from "@/lib/admin/audit-view";
import { schoolCounts, schoolStats } from "@/lib/admin/stats";
import { requireRole } from "@/lib/auth";
import { formatArabicDate, todayISO } from "@/lib/dates";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "تفاصيل المدرسة — وَشيجة" };

export default async function SchoolDetailPage({ params }: PageProps<"/admin/schools/[id]">) {
  await requireRole("super_admin");
  const { id } = await params;
  const supabase = await createClient();
  // كل الاستعلامات بالتوازي (الدور تحقق أعلاه)؛ مدرسة غير موجودة ← 404 ولا يُعرض شيء
  const [{ data: school }, { data: admins }, counts, audit] = await Promise.all([
    supabase.from("schools").select("id, name, city, is_active, created_at").eq("id", id).maybeSingle(),
    supabase.from("profiles").select("id, full_name, username, is_active, must_change_password").eq("school_id", id).eq("role", "school_admin").order("created_at").returns<AdminAccount[]>(),
    schoolCounts(supabase, id),
    loadAudit(supabase, { schoolId: id, limit: 20 }),
  ]);
  if (!school) notFound();
  const st = (counts ?? (await schoolStats(createAdminClient(), [id])))[id];

  const tiles = [
    { label: "معلمون", value: st.teachers, icon: GraduationCap },
    { label: "طلاب", value: st.students, icon: Users },
    { label: "توثيقات آخر 7 أيام", value: st.logs7d, icon: Activity },
    { label: "تقارير قرأها الأهل (7 أيام)", value: st.reportsRead7d, icon: BookOpenCheck },
    { label: "استجابات الأهل (7 أيام)", value: st.responses7d, icon: HeartHandshake },
  ];

  return (
    <div className="space-y-6">
      <div>
        <BackLink href="/admin/schools">المدارس</BackLink>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-primary">
            <Building2 className="h-6 w-6" aria-hidden />
          </span>
          <div>
            <h1 className="text-2xl font-bold">{school.name}</h1>
            <p className="text-sm text-muted">
              {school.city ?? "—"} · منذ {formatArabicDate(todayISO(new Date(school.created_at)), { day: "numeric", month: "long", year: "numeric" })}
            </p>
          </div>
          {school.is_active ? <Badge tone="success">نشطة</Badge> : <Badge tone="gentle">موقوفة</Badge>}
        </div>
      </div>

      <section aria-label="إحصاءات المدرسة">
        <p className="mb-2 text-sm text-muted">أرقام مجمّعة فقط — لا تُعرض هنا أي سجلات أو تقارير أو بيانات أطفال.</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {tiles.map((t) => (
            <Card key={t.label} className="p-4">
              <t.icon className="h-5 w-5 text-primary" aria-hidden />
              <p className="mt-2 text-2xl font-bold tabular-nums">{t.value}</p>
              <p className="text-sm text-muted">{t.label}</p>
            </Card>
          ))}
        </div>
      </section>

      <section aria-labelledby="admins-h" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="admins-h" className="text-lg font-semibold">مديرو المدرسة</h2>
          <AddAdminPanel schoolName={school.name} action={addSchoolAdmin.bind(null, id)} />
        </div>
        {admins?.length ? (
          <ul className="space-y-3">
            {admins.map((a) => (
              <AdminAccountRow key={a.id} a={a} reset={resetAdminPassword} setActive={setAdminActive} />
            ))}
          </ul>
        ) : (
          <p className="text-muted">لا يوجد مدير لهذه المدرسة.</p>
        )}
      </section>

      <SchoolStatusControl schoolId={id} active={school.is_active} setActive={setSchoolActive} />

      <section>
        <h2 className="mb-3 text-lg font-semibold">عمليات هذه المدرسة</h2>
        <AuditTable rows={audit} />
      </section>
    </div>
  );
}
