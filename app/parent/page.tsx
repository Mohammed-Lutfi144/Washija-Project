import { redirect } from "next/navigation";
import { Sparkles } from "lucide-react";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { formatArabicDate, todayISO } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export default async function ParentHome() {
  const profile = await requireRole("parent");
  const supabase = await createClient();

  // RLS تعيد فقط الأطفال المرتبطين بولي الأمر
  const { data: children } = await supabase.from("students").select("id, full_name").order("full_name");
  if (!children?.length) redirect("/join");
  const child = children[0];

  const { data: latest } = await supabase
    .from("daily_logs")
    .select("log_date, learned_today")
    .eq("student_id", child.id)
    .order("log_date", { ascending: false })
    .limit(1)
    .maybeSingle();

  return (
    <div className="space-y-4">
      <Card tone="primary">
        <p className="text-sm text-primary-ink">{formatArabicDate(todayISO())}</p>
        <h1 className="mt-1 text-2xl font-bold">أهلًا {profile.full_name}</h1>
        <p className="mt-1 text-muted">هنا تتابعون يوم {child.full_name} في المركز.</p>
      </Card>

      {latest ? (
        <Card>
          <div className="mb-2 flex items-center gap-2 text-accent-ink">
            <Sparkles className="h-5 w-5" aria-hidden />
            <span className="text-sm font-medium">آخر تقرير · {formatArabicDate(latest.log_date)}</span>
          </div>
          <CardTitle>ماذا تعلّم {child.full_name}؟</CardTitle>
          <CardDescription className="mt-2 text-base">{latest.learned_today}</CardDescription>
        </Card>
      ) : (
        <Card>
          <CardDescription className="text-base">لم يصل تقرير بعد، سيظهر هنا فور إرساله من المعلم.</CardDescription>
        </Card>
      )}
    </div>
  );
}
