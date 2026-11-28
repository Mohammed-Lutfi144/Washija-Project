import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Activity, Building2, GraduationCap, Plus, ShieldCheck, Users } from "lucide-react";
import { AuditTable } from "@/components/audit-table";
import { ListSkeleton, TilesSkeleton } from "@/components/skeletons";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { loadAudit } from "@/lib/admin/audit-view";
import { schoolCounts, schoolStats } from "@/lib/admin/stats";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "لوحة المشرف — وَشيجة" };

export default async function AdminHome() {
  const profile = await requireRole("super_admin");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-primary">
            <ShieldCheck className="h-6 w-6" aria-hidden />
          </span>
          <div>
            <h1 className="text-2xl font-bold">أهلًا {profile.full_name || profile.username}</h1>
            <p className="text-sm text-muted">لوحة المشرف الأعلى</p>
          </div>
        </div>
        <Link href="/admin/schools/new" className={buttonClasses()}>
          <Plus className="h-5 w-5" aria-hidden />
          إنشاء مدرسة
        </Link>
      </div>

      {/* الأعداد والسجل يُبثّان منفصلين (الدور تحقق أعلاه) */}
      <Suspense fallback={<TilesSkeleton count={4} />}>
        <AdminTiles />
      </Suspense>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">آخر العمليات</h2>
          <Link href="/admin/audit" className="text-sm text-primary hover:underline">السجل الكامل</Link>
        </div>
        <Suspense fallback={<ListSkeleton rows={4} className="h-12" />}>
          <RecentAudit />
        </Suspense>
      </section>
    </div>
  );
}

async function AdminTiles() {
  const supabase = await createClient();
  const [{ data: schools }, counts] = await Promise.all([supabase.from("schools").select("id, is_active"), schoolCounts(supabase)]);
  const ids = (schools ?? []).map((s) => s.id);
  // أرقام مجمّعة فقط
  const stats = counts ?? (await schoolStats(createAdminClient(), ids));
  const sum = (k: "teachers" | "students" | "logs7d") => Object.values(stats).reduce((a, s) => a + s[k], 0);
  const tiles = [
    { label: "المدارس", value: ids.length, sub: `${(schools ?? []).filter((s) => !s.is_active).length} موقوفة`, icon: Building2 },
    { label: "المعلمون", value: sum("teachers"), icon: GraduationCap },
    { label: "الطلاب", value: sum("students"), icon: Users },
    { label: "توثيقات آخر 7 أيام", value: sum("logs7d"), icon: Activity },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tiles.map((t) => (
        <Card key={t.label} className="p-4">
          <t.icon className="h-5 w-5 text-primary" aria-hidden />
          <p className="mt-2 text-2xl font-bold tabular-nums">{t.value}</p>
          <p className="text-sm text-muted">{t.label}</p>
          {t.sub && <p className="text-xs text-muted">{t.sub}</p>}
        </Card>
      ))}
    </div>
  );
}

async function RecentAudit() {
  const supabase = await createClient();
  return <AuditTable rows={await loadAudit(supabase, { limit: 6 })} />;
}
