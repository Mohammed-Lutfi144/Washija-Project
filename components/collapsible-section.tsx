import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** قسم قابل للطي (details/summary أصلي: يعمل بلوحة المفاتيح وقارئات الشاشة). */
export function CollapsibleSection({
  title,
  description,
  defaultOpen = false,
  forceOpen = false,
  children,
}: {
  title: string;
  description?: string;
  defaultOpen?: boolean;
  forceOpen?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details
      open={defaultOpen || forceOpen || undefined}
      className="group rounded-2xl border border-border bg-surface [&_summary::-webkit-details-marker]:hidden"
    >
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 sm:px-6">
        <span>
          <span className="block font-semibold">{title}</span>
          {description && <span className="block text-sm text-muted">{description}</span>}
        </span>
        <ChevronDown className={cn("h-5 w-5 shrink-0 text-muted transition-transform group-open:rotate-180")} aria-hidden />
      </summary>
      <div className="space-y-4 border-t border-border px-5 py-5 sm:px-6">{children}</div>
    </details>
  );
}
