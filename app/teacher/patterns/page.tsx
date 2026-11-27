import type { Metadata } from "next";
import { Sparkles } from "lucide-react";
import { reviewPattern } from "@/app/actions/patterns";
import { BackLink } from "@/components/back-link";
import { PatternCard, type PatternView } from "@/components/pattern-card";
import { Card } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "الأنماط بانتظار الاعتماد — وَشيجة" };

/** الأنماط المعلّقة لكل طلاب المعلم (القسم 6.6) — التميز أولًا ثم الأحدث. */
export default async function PatternsPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("patterns")
    .select("id, student_id, scope, category, title, description, evidence, confidence, is_persistent, first_seen, last_seen, occurrences, status, teacher_comment, students(full_name)")
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .returns<(Omit<PatternView, "student_name"> & { students: { full_name: string } | null })[]>();

  const order = { strength: 0, learning: 1, behavior: 2, home_engagement: 3 };
  const patterns: PatternView[] = (data ?? [])
    .map((p) => ({ ...p, student_name: p.students?.full_name }))
    .sort((a, b) => Number(b.is_persistent) - Number(a.is_persistent) || order[a.category] - order[b.category]);

  return (
    <div className="mx-auto max-w-3xl">
      <BackLink href="/teacher">طلابي</BackLink>
      <h1 className="text-2xl font-bold">الأنماط بانتظار اعتمادك</h1>
      <p className="mt-1 mb-6 text-muted">لا يرى الأهل أي نمط قبل اعتمادك. راجع الأدلة، وعدّل الصياغة إن لزم.</p>
      {patterns.length ? (
        <ul className="space-y-4">
          {patterns.map((p) => (
            <li key={p.id}>
              <PatternCard p={p} review={reviewPattern} />
            </li>
          ))}
        </ul>
      ) : (
        <Card className="text-center">
          <Sparkles className="mx-auto h-8 w-8 text-accent" aria-hidden />
          <p className="mt-2 text-muted">لا توجد أنماط معلّقة. استخدم «حلّل الآن» في ملف أي طالب، أو انتظر التحليل الدوري.</p>
        </Card>
      )}
    </div>
  );
}
