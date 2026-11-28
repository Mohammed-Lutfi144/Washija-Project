import type { Metadata } from "next";
import { HeartHandshake } from "lucide-react";
import { AuthShell } from "@/components/auth-shell";

export const metadata: Metadata = { title: "الدخول لأولياء الأمور — وَشيجة", robots: { index: false } };

/** ولي أمر بلا جلسة يفتح /parent: لا صفحة كلمة مرور له، بل طلب رابط جديد من المعلم (PLAN-ACCOUNTS 3). */
export default function ParentAccessPage() {
  return (
    <AuthShell title="مرحبًا بكم من جديد" subtitle="يدخل أولياء الأمور إلى وَشيجة برابط خاص، دون اسم مستخدم أو كلمة مرور.">
      <div className="surface-tint flex items-start gap-3 rounded-xl bg-primary-soft p-4">
        <HeartHandshake className="mt-0.5 h-6 w-6 shrink-0 text-primary" aria-hidden />
        <div className="leading-relaxed">
          <p className="font-semibold">اطلبوا من معلم طفلكم رابط دخول جديدًا</p>
          <p className="mt-1 text-sm">سيصلكم عبر واتساب. افتحوه من متصفح الجوال على هذا الجهاز، وستبقون داخلين دون الحاجة للدخول مرة أخرى.</p>
        </div>
      </div>
    </AuthShell>
  );
}
