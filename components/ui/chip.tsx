import { cn } from "@/lib/utils";

/** شريحة قابلة للنقر: للاقتراحات السريعة والاختيار المتعدد. */
export function Chip({
  selected = false,
  className,
  type = "button",
  ...props
}: React.ComponentProps<"button"> & { selected?: boolean }) {
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cn(
        "inline-flex min-h-10 items-center gap-1.5 rounded-full border px-4 text-sm transition-colors cursor-pointer",
        selected
          ? "border-primary bg-primary-soft text-primary-ink font-medium"
          : "border-border bg-surface text-text hover:border-primary/40 hover:bg-primary-soft/60",
        className,
      )}
      {...props}
    />
  );
}
