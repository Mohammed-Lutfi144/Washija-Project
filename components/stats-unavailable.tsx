import { Info } from "lucide-react";

/** يظهر قبل تطبيق هجرة دوال الإحصاء (0006) بدل كسر الصفحة. */
export function StatsUnavailable() {
  return (
    <p role="status" className="surface-tint flex items-start gap-2 rounded-2xl border border-sky/30 bg-sky-soft p-4 text-sm">
      <Info className="mt-0.5 h-5 w-5 shrink-0 text-sky-ink" aria-hidden />
      الإحصاءات ستظهر هنا بعد تفعيل تحديث قاعدة البيانات الخاص بلوحة المدرسة. القوائم الأساسية متاحة الآن.
    </p>
  );
}
