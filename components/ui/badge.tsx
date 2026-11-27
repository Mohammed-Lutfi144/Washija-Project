import { cn } from "@/lib/utils";

// النص دائمًا *-ink على خلفيته -soft (≥ 4.5:1، انظر npm run check:contrast)
const tones = {
  neutral: "bg-border/70 text-text",
  primary: "bg-primary-soft text-primary-ink",
  accent: "bg-accent-soft text-accent-ink",
  sky: "bg-sky-soft text-sky-ink",
  lavender: "bg-lavender-soft text-lavender-ink",
  success: "bg-success-soft text-success-ink",
  warning: "bg-warning-soft text-warning-ink",
  gentle: "bg-gentle-red-soft text-gentle-red-ink",
} as const;

export type BadgeTone = keyof typeof tones;

export function Badge({
  tone = "neutral",
  className,
  ...props
}: React.ComponentProps<"span"> & { tone?: BadgeTone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}
