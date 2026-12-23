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
    <main className="flex flex-1 flex-col items-center">
      <div className="flex w-full justify-center bg-brand-pink pt-8 pb-16 sm:pt-10 sm:pb-20">
        <Link href="/" aria-label="وَشيجة — الصفحة الرئيسية · Washijah home">
          <Logo variant="white" height={64} priority />
        </Link>
      </div>
      <div className="-mt-10 w-full max-w-md px-4 pb-10">
        <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm sm:p-8">
          <h1 className="text-2xl font-bold">{title}</h1>
          {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </div>
        {footer && <div className="mt-6 text-center text-sm text-muted">{footer}</div>}
      </div>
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
          ? "mb-4 rounded-xl bg-gentle-red-soft px-4 py-3 text-sm text-gentle-red-ink"
          : "mb-4 rounded-xl bg-primary-soft px-4 py-3 text-sm text-primary-ink"
      }
    >
      {children}
    </p>
  );
}
