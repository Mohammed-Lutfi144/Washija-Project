import type { AuditRow } from "@/lib/admin/audit-view";

const fmt = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { timeZone: "Asia/Riyadh", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** جدول سجل التدقيق: من فعل ماذا ومتى — بلا كلمات مرور ولا رموز ولا بيانات أطفال. */
export function AuditTable({ rows }: { rows: AuditRow[] }) {
  if (!rows.length) return <p className="text-muted">لا توجد عمليات مسجلة بعد.</p>;
  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
      <table className="w-full min-w-[36rem] text-sm">
        <thead className="bg-bg text-muted">
          <tr>
            <th className="px-4 py-3 text-start font-medium">الوقت</th>
            <th className="px-4 py-3 text-start font-medium">العملية</th>
            <th className="px-4 py-3 text-start font-medium">المنفّذ</th>
            <th className="px-4 py-3 text-start font-medium">المدرسة</th>
            <th className="px-4 py-3 text-start font-medium">التفاصيل</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-border">
              <td className="px-4 py-2.5 whitespace-nowrap tabular-nums text-muted">{fmt.format(new Date(r.created_at))}</td>
              <td className="px-4 py-2.5 font-medium">{r.label}</td>
              <td className="px-4 py-2.5" dir="ltr"><span className="block text-start">{r.actor}</span></td>
              <td className="px-4 py-2.5">{r.school ?? "—"}</td>
              <td className="px-4 py-2.5 text-muted" dir="ltr"><span className="block text-start">{r.detail ?? "—"}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
