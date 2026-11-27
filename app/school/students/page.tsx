import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { StatsUnavailable } from "@/components/stats-unavailable";
import { countNoun, STUDENTS } from "@/lib/arabic";
import { requireRole } from "@/lib/auth";
import { formatArabicDate } from "@/lib/dates";
import { loadStudentsStatus } from "@/lib/school/data";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "الطلاب — وَشيجة" };

/** أسماء الطلاب وحالة المتابعة فقط — لا سجلات ولا تقارير ولا ملاحظات صحية. */
export default async function StudentsPage() {
  await requireRole("school_admin");
  const supabase = await createClient();
  const status = await loadStudentsStatus(supabase);

  if (!status.available) {
    const { data } = await supabase.rpc("school_students");
    const names = (data ?? []) as { id: string; full_name: string; need_type: string }[];
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">الطلاب</h1>
        <StatsUnavailable />
        <ul className="grid gap-2 sm:grid-cols-2">
          {names.map((s) => (
            <li key={s.id} className="rounded-2xl border border-border bg-surface px-4 py-3">
              <p className="font-medium">{s.full_name}</p>
              <p className="text-sm text-muted">{s.need_type}</p>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const rows = status.data;
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">الطلاب</h1>
        <p className="text-sm text-muted">{countNoun(rows.length, STUDENTS)} · الأسماء وحالة المتابعة فقط.</p>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
        <table className="w-full min-w-[36rem] text-sm">
          <thead className="bg-bg text-muted">
            <tr>
              <th className="px-4 py-3 text-start font-medium">الطالب</th>
              <th className="px-4 py-3 text-start font-medium">المعلم</th>
              <th className="px-4 py-3 text-start font-medium">التوثيق (14 يومًا)</th>
              <th className="px-4 py-3 text-start font-medium">آخر توثيق</th>
              <th className="px-4 py-3 text-start font-medium">ولي الأمر</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id} className="border-t border-border">
                <td className="px-4 py-2.5">
                  <span className="font-medium">{s.full_name}</span>
                  <span className="block text-xs text-muted">{s.need_type}</span>
                </td>
                <td className="px-4 py-2.5">{s.teacher_name ?? "—"}</td>
                <td className="px-4 py-2.5 tabular-nums">
                  {s.documented_14} / {s.expected_14}
                  {s.expected_14 > 0 && s.documented_14 === 0 && <Badge tone="warning" className="ms-2">بحاجة لمتابعة</Badge>}
                </td>
                <td className="px-4 py-2.5 text-muted">{s.last_log ? formatArabicDate(s.last_log, { day: "numeric", month: "short" }) : "—"}</td>
                <td className="px-4 py-2.5">{s.has_guardian ? <Badge tone="success">منضم</Badge> : <Badge>لم ينضم بعد</Badge>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
