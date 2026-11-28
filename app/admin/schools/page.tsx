import type { Metadata } from "next";
import Link from "next/link";
import { Building2, ChevronLeft, GraduationCap, Plus, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { schoolCounts, schoolStats } from "@/lib/admin/stats";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "المدارس — وَشيجة" };

export default async function SchoolsPage() {
  await requireRole("super_admin");
  const supabase = await createClient();
  const [{ data: schools }, counts] = await Promise.all([
    supabase.from("schools").select("id, name, city, is_active, created_at").order("created_at", { ascending: false }),
    schoolCounts(supabase),
  ]);
  const stats = counts ?? (await schoolStats(createAdminClient(), (schools ?? []).map((s) => s.id)));

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">المدارس</h1>
          <p className="text-sm text-muted">{schools?.length ?? 0} مدرسة على المنصة</p>
        </div>
        <Link href="/admin/schools/new" className={buttonClasses()}>
          <Plus className="h-5 w-5" aria-hidden />
          إنشاء مدرسة
        </Link>
      </div>

      {schools?.length ? (
        <ul className="grid gap-4 sm:grid-cols-2">
          {schools.map((s) => {
            const st = stats[s.id];
            return (
              <li key={s.id}>
                <Link href={`/admin/schools/${s.id}`} className="block rounded-2xl focus-visible:outline-offset-4">
                  <Card className="h-full transition-colors hover:border-primary/40">
                    <div className="flex items-start gap-3">
                      <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
                        <Building2 className="h-5 w-5" aria-hidden />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">{s.name}</p>
                        <p className="text-sm text-muted">{s.city ?? "—"}</p>
                      </div>
                      {s.is_active ? <Badge tone="success">نشطة</Badge> : <Badge tone="gentle">موقوفة</Badge>}
                      <ChevronLeft className="h-5 w-5 shrink-0 text-muted" aria-hidden />
                    </div>
                    <div className="mt-4 flex flex-wrap gap-4 text-sm text-muted">
                      <span className="inline-flex items-center gap-1"><GraduationCap className="h-4 w-4" aria-hidden /><span className="tabular-nums font-medium text-text">{st.teachers}</span> معلمون</span>
                      <span className="inline-flex items-center gap-1"><Users className="h-4 w-4" aria-hidden /><span className="tabular-nums font-medium text-text">{st.students}</span> طلاب</span>
                      <span><span className="tabular-nums font-medium text-text">{st.logs7d}</span> توثيقًا هذا الأسبوع</span>
                    </div>
                  </Card>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <Card className="text-center text-muted">لا توجد مدارس بعد.</Card>
      )}
    </div>
  );
}
