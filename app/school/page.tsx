import type { Metadata } from "next";
import { GraduationCap, School, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "لوحة المدرسة — وَشيجة" };

// لوحة مدير المدرسة الكاملة (إدارة المعلمين والإحصاءات) في المرحلة «د».
// مدير المدرسة لا يقرأ جدول الطلاب مباشرة: الأسماء والاحتياج فقط عبر school_students().
export default async function SchoolHome() {
  const profile = await requireRole("school_admin");
  const supabase = await createClient();
  const [{ data: school }, { data: teachers }, { data: students }] = await Promise.all([
    supabase.from("schools").select("name, city").eq("id", profile.school_id!).single(),
    supabase.from("profiles").select("id").eq("role", "teacher").eq("school_id", profile.school_id!),
    supabase.rpc("school_students"),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-primary">
          <School className="h-6 w-6" aria-hidden />
        </span>
        <div>
          <h1 className="text-2xl font-bold">{school?.name}</h1>
          <p className="text-sm text-muted">أهلًا {profile.full_name}. إدارة المعلمين والإحصاءات قادمة في مرحلة لاحقة.</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Card className="flex items-center gap-3">
          <GraduationCap className="h-6 w-6 text-primary" aria-hidden />
          <span>
            <span className="block text-2xl font-bold">{teachers?.length ?? 0}</span>
            <span className="text-sm text-muted">معلمون</span>
          </span>
        </Card>
        <Card className="flex items-center gap-3">
          <Users className="h-6 w-6 text-sky" aria-hidden />
          <span>
            <span className="block text-2xl font-bold">{students?.length ?? 0}</span>
            <span className="text-sm text-muted">طلاب</span>
          </span>
        </Card>
      </div>
    </div>
  );
}
