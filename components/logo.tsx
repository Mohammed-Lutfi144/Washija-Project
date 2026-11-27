import { cn } from "@/lib/utils";

/** شعار وَشيجة: حلقتان متشابكتان (المركز والبيت). */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-xl font-bold text-text", className)}>
      <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden>
        <circle cx="12" cy="16" r="8" fill="none" stroke="var(--primary)" strokeWidth="3" />
        <circle cx="20" cy="16" r="8" fill="none" stroke="var(--accent)" strokeWidth="3" />
      </svg>
      وَشيجة
    </span>
  );
}
