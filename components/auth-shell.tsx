import Link from "next/link";
import { Logo } from "@/components/logo";

/** إطار صفحات الدخول والتسجيل والانضمام: شعار + بطاقة في المنتصف. */
export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <main className="flex flex-1 flex-col items-center px-4 py-8 sm:justify-center sm:py-12">
      <Link href="/" className="mb-8" aria-label="الصفحة الرئيسية">
        <Logo />
      </Link>
      <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 sm:p-8">
        <h1 className="text-2xl font-bold">{title}</h1>
        {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
        <div className="mt-6">{children}</div>
      </div>
      {footer && <div className="mt-6 text-center text-sm text-muted">{footer}</div>}
    </main>
  );
}

/** رسالة لطيفة أعلى النموذج (خطأ أو معلومة). */
export function FormNotice({ tone = "error", children }: { tone?: "error" | "info"; children: React.ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={
        tone === "error"
          ? "mb-4 rounded-xl bg-gentle-red-soft px-4 py-3 text-sm text-[#a65543]"
          : "mb-4 rounded-xl bg-primary-soft px-4 py-3 text-sm text-primary"
      }
    >
      {children}
    </p>
  );
}
