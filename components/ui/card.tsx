import { cn } from "@/lib/utils";

// الأسطح الملوّنة تحمل surface-tint ليبقى النص الثانوي ≥ 4.5:1 فوقها
const tones = {
  default: "bg-surface border-border",
  primary: "surface-tint bg-primary-soft border-primary/15",
  accent: "surface-tint bg-accent-soft border-accent/30",
  sky: "surface-tint bg-sky-soft border-sky/30",
  lavender: "surface-tint bg-lavender-soft border-lavender/40",
} as const;

export type CardTone = keyof typeof tones;

export function Card({
  tone = "default",
  className,
  ...props
}: React.ComponentProps<"div"> & { tone?: CardTone }) {
  return <div className={cn("rounded-2xl border p-5 sm:p-6", tones[tone], className)} {...props} />;
}

export function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("mb-4 flex items-start gap-3", className)} {...props} />;
}

export function CardTitle({ className, ...props }: React.ComponentProps<"h3">) {
  return <h3 className={cn("text-lg font-semibold leading-snug", className)} {...props} />;
}

export function CardDescription({ className, ...props }: React.ComponentProps<"p">) {
  return <p className={cn("text-sm text-muted", className)} {...props} />;
}
