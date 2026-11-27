import type { Metadata } from "next";
import { Building2, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "لوحة المشرف — وَشيجة" };

// لوحة المشرف الأعلى الكاملة (إنشاء المدارس والمديرين، الإيقاف، سجل التدقيق) في المرحلة «ج».
export default async function AdminHome() {
  const profile = await requireRole("super_admin");
  const supabase = await createClient();
  const { data: schools } = await supabase.from("schools").select("id, name, city, is_active").order("created_at");

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-primary">
          <ShieldCheck className="h-6 w-6" aria-hidden />
        </span>
        <div>
          <h1 className="text-2xl font-bold">أهلًا {profile.full_name || profile.username}</h1>
          <p className="text-sm text-muted">لوحة المشرف الأعلى — إدارة المدارس وحسابات مديريها قادمة في المرحلة التالية.</p>
        </div>
      </div>
      <Card>
        <h2 className="mb-3 font-semibold">المدارس ({schools?.length ?? 0})</h2>
        <ul className="space-y-2">
          {(schools ?? []).map((s) => (
            <li key={s.id} className="flex items-center gap-2 rounded-xl bg-bg px-4 py-3">
              <Building2 className="h-4 w-4 text-muted" aria-hidden />
              <span className="font-medium">{s.name}</span>
              {s.city && <span className="text-sm text-muted">· {s.city}</span>}
              {!s.is_active && <span className="ms-auto text-sm text-gentle-red-ink">موقوفة</span>}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
