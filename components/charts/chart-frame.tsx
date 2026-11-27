import { Table2 } from "lucide-react";

/** إطار الرسم: عنوان، وصف قصير، الرسم، ثم «عرض كجدول» (بديل نصي لمن لا يعتمد على الألوان). */
export function ChartFrame({
  title,
  subtitle,
  children,
  table,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  table: { head: string[]; rows: (string | number)[][] };
}) {
  return (
    <figure className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
      <figcaption className="mb-3">
        <span className="block font-semibold">{title}</span>
        {subtitle && <span className="block text-sm text-muted">{subtitle}</span>}
      </figcaption>
      {children}
      <details className="mt-3 text-sm">
        <summary className="inline-flex min-h-10 cursor-pointer items-center gap-1 text-muted hover:text-text">
          <Table2 className="h-4 w-4" aria-hidden />
          عرض كجدول
        </summary>
        <div className="mt-2 max-h-64 overflow-auto rounded-xl border border-border">
          <table className="w-full text-start text-sm">
            <thead className="sticky top-0 bg-bg">
              <tr>
                {table.head.map((h) => (
                  <th key={h} className="px-3 py-2 text-start font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((r, i) => (
                <tr key={i} className="border-t border-border">
                  {r.map((c, j) => (
                    <td key={j} className="px-3 py-1.5 tabular-nums">{c}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

/** مفتاح ألوان HTML (يبقى ضمن اتجاه الصفحة RTL، والنص بلون النص لا بلون السلسلة). */
export function Legend({ items }: { items: { label: string; color: string; dashed?: boolean; dot?: boolean }[] }) {
  return (
    <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
      {items.map((it) => (
        <li key={it.label} className="inline-flex items-center gap-1.5">
          {it.dot ? (
            <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: it.color }} aria-hidden />
          ) : (
            <span className="inline-block h-0.5 w-5 rounded" style={{ background: it.dashed ? "none" : it.color, borderTop: it.dashed ? `2px dashed ${it.color}` : undefined }} aria-hidden />
          )}
          {it.label}
        </li>
      ))}
    </ul>
  );
}
