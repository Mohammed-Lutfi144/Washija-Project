import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "إنشاء حساب — وَشيجة" };

export default function SignupPage() {
  return (
    <AuthShell
      title="إنشاء حساب"
      subtitle="اختر دورك لنجهّز لك الواجهة المناسبة."
      footer={
        <>
          لديك حساب؟{" "}
          <Link href="/login" className="font-medium text-primary hover:underline">
            سجّل الدخول
          </Link>
        </>
      }
    >
      <SignupForm />
    </AuthShell>
  );
}
