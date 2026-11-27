import { CircleCheck, PenLine, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { ageInYears, formatArabicDate, todayISO } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export default async function TeacherHome() {
  const profile = await requireRole("teacher");
  const supabase = await createClient();
  const today = todayISO();

  const [{ data: students }, { data: todayLogs }] = await Promise.all([
    supabase.from("students").select("id, full_name, need_type, birth_date").order("full_name"),
    supabase.from("daily_logs").select("student_id").eq("log_date", today),
  ]);
  const documented = new Set((todayLogs ?? []).map((l) => l.student_id));

  return (
    <div>
      <p className="text-sm text-muted">{formatArabicDate(today)}</p>
      <h1 className="mt-1 text-2xl font-bold sm:text-3xl">أهلًا {profile.full_name} 👋</h1>
      <p className="mt-1 text-muted">
        {students?.length ? `لديك ${students.length} طلاب، وُثّق منهم اليوم ${documented.size}.` : "لم تُضف طلابًا بعد."}
      </p>

      <ul className="mt-8 grid gap-4 sm:grid-cols-2">
        {(students ?? []).map((s) => (
          <li key={s.id}>
            <Card className="flex items-center gap-4">
              <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
                <UserRound className="h-6 w-6" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{s.full_name}</p>
                <p className="text-sm text-muted">
                  {s.need_type} · {ageInYears(s.birth_date)} سنوات
                </p>
              </div>
              {documented.has(s.id) ? (
                <Badge tone="success">
                  <CircleCheck className="h-3.5 w-3.5" aria-hidden />
                  وُثّق اليوم
                </Badge>
              ) : (
                <Badge tone="accent">
                  <PenLine className="h-3.5 w-3.5" aria-hidden />
                  لم يُوثّق
                </Badge>
              )}
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
