"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDownUp, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { formatArabicDate } from "@/lib/dates";
import type { TeacherStat } from "@/lib/school/data";

type Key = "full_name" | "students" | "documentation_rate" | "read_rate" | "completion_rate" | "last_log";
const COLS: { key: Key; label: string }[] = [
  { key: "full_name", label: "المعلم" },
  { key: "students", label: "الطلاب" },
  { key: "documentation_rate", label: "التوثيق" },
  { key: "read_rate", label: "قراءة الأهل" },
  { key: "completion_rate", label: "تنفيذ الأنشطة" },
  { key: "last_log", label: "آخر نشاط" },
];

const pct = (n: number | null) => (n === null ? "—" : `${Math.round(n * 100)}%`);

/** جدول المعلمين مع بحث وترتيب (أرقام مجمّعة فقط). */
export function SchoolTeachersTable({ rows }: { rows: TeacherStat[] }) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ key: Key; dir: 1 | -1 }>({ key: "full_name", dir: 1 });

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = rows.filter((r) => !term || r.full_name.toLowerCase().includes(term) || (r.username ?? "").includes(term));
    return [...list].sort((a, b) => {
      const x = a[sort.key];
      const y = b[sort.key];
      if (x === y) return 0;
      if (x === null) return 1; // الفارغ في الآخر دائمًا
      if (y === null) return -1;
      return (typeof x === "string" ? x.localeCompare(String(y), "ar") : (x as number) - (y as number)) * sort.dir;
    });
  }, [rows, q, sort]);

  return (
    <div className="space-y-3">
      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث باسم المعلم أو اسم المستخدم" className="ps-9" aria-label="بحث في المعلمين" />
      </div>
      <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
        <table className="w-full min-w-[40rem] text-sm">
          <thead className="bg-bg text-muted">
            <tr>
              {COLS.map((c) => (
                <th key={c.key} className="px-4 py-2 text-start font-medium" aria-sort={sort.key === c.key ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
                  <button
                    type="button"
                    onClick={() => setSort((s) => ({ key: c.key, dir: s.key === c.key ? ((s.dir * -1) as 1 | -1) : c.key === "full_name" ? 1 : -1 }))}
                    className="inline-flex min-h-10 cursor-pointer items-center gap-1 hover:text-text"
                  >
                    {c.label}
                    <ArrowDownUp className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.teacher_id} className="border-t border-border">
                <td className="px-4 py-2.5">
                  <Link href={`/school/teachers/${r.teacher_id}`} className="font-medium text-primary hover:underline">{r.full_name}</Link>
                  <span className="ms-2 inline-flex gap-1">
                    {!r.is_active && <Badge tone="gentle">موقوف</Badge>}
                    {r.must_change_password && <Badge tone="warning">لم يدخل بعد</Badge>}
                  </span>
                </td>
                <td className="px-4 py-2.5 tabular-nums">{r.students}</td>
                <td className="px-4 py-2.5 tabular-nums">{pct(r.documentation_rate)}</td>
                <td className="px-4 py-2.5 tabular-nums">{pct(r.read_rate)}</td>
                <td className="px-4 py-2.5 tabular-nums">{pct(r.completion_rate)}</td>
                <td className="px-4 py-2.5 text-muted">{r.last_log ? formatArabicDate(r.last_log, { day: "numeric", month: "short" }) : "—"}</td>
              </tr>
            ))}
            {!shown.length && (
              <tr>
                <td colSpan={COLS.length} className="px-4 py-6 text-center text-muted">لا نتائج.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
