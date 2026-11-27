import { cn } from "@/lib/utils";

const tones = {
  default: "bg-surface border-border",
  primary: "bg-primary-soft border-primary/15",
  accent: "bg-accent-soft border-accent/25",
  sky: "bg-sky-soft border-sky/25",
} as const;

export function Card({
  tone = "default",
  className,
  ...props
}: React.ComponentProps<"div"> & { tone?: keyof typeof tones }) {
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
