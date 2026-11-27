import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth-shell";
import { DemoButtons } from "@/components/demo-buttons";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "تسجيل الدخول — وَشيجة" };

export default function LoginPage() {
  return (
    <AuthShell
      title="أهلًا بعودتك"
      subtitle="للمعلمين وإدارة المدارس. تُنشأ الحسابات من إدارة المدرسة."
      footer="أولياء الأمور يدخلون برابط يرسله معلم الطفل، دون اسم مستخدم أو كلمة مرور."
    >
      <Suspense>
        <LoginForm />
      </Suspense>

      <div className="my-6 flex items-center gap-3 text-sm text-muted">
        <span className="h-px flex-1 bg-border" />
        أو جرّب مباشرة
        <span className="h-px flex-1 bg-border" />
      </div>
      <DemoButtons stacked />
    </AuthShell>
  );
}
