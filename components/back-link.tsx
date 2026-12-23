import Link from "next/link";
import { ChevronRight } from "lucide-react";

/** رابط رجوع (السهم يشير لليمين في الاتجاه العربي). */
export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="mb-4 inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:text-text">
      <ChevronRight className="h-4 w-4 ltr:rotate-180" aria-hidden />
      {children}
    </Link>
  );
}
