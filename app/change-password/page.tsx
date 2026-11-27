import type { Metadata } from "next";
import { AuthShell } from "@/components/auth-shell";
import { ChangePasswordForm } from "./change-password-form";

export const metadata: Metadata = { title: "تغيير كلمة المرور — وَشيجة" };

/** إجباري عند أول دخول (proxy.ts يوجّه إليه ما دام must_change_password مفعّلًا). */
export default function ChangePasswordPage() {
  return (
    <AuthShell title="اختر كلمة مرور جديدة" subtitle="لحماية حسابك، استبدل كلمة المرور المؤقتة بكلمة تعرفها وحدك.">
      <ChangePasswordForm />
    </AuthShell>
  );
}
