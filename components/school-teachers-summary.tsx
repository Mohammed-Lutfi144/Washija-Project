import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { countNoun, STUDENTS } from "@/lib/arabic";
import { formatArabicDate } from "@/lib/dates";
import { pct, type TeacherStat } from "@/lib/school/data";

const LIMIT = 5;

/**
 * أولوية المتابعة (الأعلى أولًا): موقوف ومعه طلاب، ثم لم يدخل بعد، ثم الأقل توثيقًا.
 * من لا طلاب له ولا مشكلة يأتي أخيرًا.
 */
function priority(t: TeacherStat): number {
  if (!t.is_active && t.students > 0) return 0;
  if (t.must_change_password) return 1;
  if (t.students > 0 && t.documentation_rate !== null) return 2 + t.documentation_rate; // 2..3
  return 4;
}

/** ملخص المعلمين في الرئيسية: أكثر خمسة يحتاجون متابعة، بلا بحث ولا ترتيب (موجودان في /school/teachers). */
export function SchoolTeachersSummary({ rows }: { rows: TeacherStat[] }) {
  const top = [...rows].sort((a, b) => priority(a) - priority(b) || a.full_name.localeCompare(b.full_name, "ar")).slice(0, LIMIT);

  return (
    <section aria-labelledby="teachers-h">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 id="teachers-h" className="text-lg font-semibold">المعلمون</h2>
          {rows.length > LIMIT && <p className="text-sm text-muted">الأكثر احتياجًا للمتابعة أولًا</p>}
        </div>
        <Link href="/school/teachers/new" className="text-sm text-primary hover:underline">إضافة معلم</Link>
      </div>
      {top.length ? (
        <Card className="divide-y divide-border p-0">
          {top.map((t) => (
            <Link key={t.teacher_id} href={`/school/teachers/${t.teacher_id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-bg" data-teacher-row>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium text-primary">{t.full_name}</span>
                  {!t.is_active && <Badge tone="gentle">موقوف</Badge>}
                  {t.must_change_password && <Badge tone="warning">لم يدخل بعد</Badge>}
                </div>
                <p className="mt-0.5 text-sm text-muted">
                  {countNoun(t.students, STUDENTS)} · التوثيق {pct(t.documentation_rate)} · آخر توثيق{" "}
                  {t.last_log ? formatArabicDate(t.last_log, { day: "numeric", month: "short" }) : "—"}
                </p>
              </div>
              <ChevronLeft className="h-5 w-5 shrink-0 text-muted" aria-hidden />
            </Link>
          ))}
        </Card>
      ) : (
        <Card className="text-muted">لا يوجد معلمون بعد.</Card>
      )}
      <Link href="/school/teachers" className="mt-3 inline-flex min-h-11 items-center gap-1 font-medium text-primary hover:underline">
        عرض كل المعلمين{rows.length > LIMIT ? ` (${rows.length})` : ""}
        <ChevronLeft className="h-4 w-4" aria-hidden />
      </Link>
    </section>
  );
}
