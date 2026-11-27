import type { Metadata } from "next";
import { AuthShell } from "@/components/auth-shell";
import { JoinForm } from "./join-form";

export const metadata: Metadata = { title: "ربط حساب طفلك — وَشيجة" };

export default function JoinPage() {
  return (
    <AuthShell
      title="اربط حسابك بطفلك"
      subtitle="أدخل رمز الدعوة المكوّن من 6 أحرف الذي أرسله لك المعلم."
    >
      <JoinForm />
    </AuthShell>
  );
}
