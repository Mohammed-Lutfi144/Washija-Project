import { cn } from "@/lib/utils";

const tones = {
  neutral: "bg-border/60 text-text",
  primary: "bg-primary-soft text-primary",
  accent: "bg-accent-soft text-[#a8641f]",
  sky: "bg-sky-soft text-[#3d74a8]",
  success: "bg-success-soft text-[#3f7d4b]",
  warning: "bg-warning-soft text-[#8a6a14]",
  gentle: "bg-gentle-red-soft text-[#a65543]",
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
