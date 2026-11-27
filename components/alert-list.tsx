import Link from "next/link";
import { Bell, X } from "lucide-react";
import { dismissAlert } from "@/app/actions/patterns";
import { formatArabicDate, todayISO } from "@/lib/dates";

export type AlertRow = { id: string; student_id: string; kind: string; message: string; created_at: string; students?: { full_name: string } | null };

/** تنبيهات القواعد الثابتة للمعلم، بلغة لطيفة، مع إخفاء بعد الاطلاع. */
export function AlertList({ alerts, linkStudent = true }: { alerts: AlertRow[]; linkStudent?: boolean }) {
  if (!alerts.length) return null;
  return (
    <ul className="space-y-2">
      {alerts.map((a) => (
        <li key={a.id} className="surface-tint flex items-start gap-3 rounded-2xl border border-sky/30 bg-sky-soft p-4">
          <Bell className="mt-0.5 h-5 w-5 shrink-0 text-sky-ink" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="leading-relaxed">{a.message}</p>
            <p className="mt-1 text-xs text-muted">
              {formatArabicDate(todayISO(new Date(a.created_at)))}
              {linkStudent && a.students && (
                <>
                  {" · "}
                  <Link href={`/teacher/students/${a.student_id}`} className="text-sky-ink underline">ملف {a.students.full_name}</Link>
                </>
              )}
            </p>
          </div>
          <form action={dismissAlert.bind(null, a.id)}>
            <button type="submit" aria-label="إخفاء التنبيه" className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-muted hover:bg-surface hover:text-text">
              <X className="h-4 w-4" aria-hidden />
            </button>
          </form>
        </li>
      ))}
    </ul>
  );
}
