import { cn } from "@/lib/utils";

const variants = {
  primary: "bg-primary text-white hover:bg-primary-hover",
  secondary: "bg-surface text-text border border-border hover:bg-bg",
  soft: "bg-primary-soft text-primary-ink hover:bg-brand-pink/60",
  accent: "bg-accent text-text hover:bg-accent/90",
  ghost: "bg-transparent text-text hover:bg-primary-soft",
} as const;

const sizes = {
  md: "h-12 px-5 text-base",
  lg: "h-14 px-6 text-lg",
  icon: "h-12 w-12 p-0",
} as const;

export type ButtonVariant = keyof typeof variants;
export type ButtonSize = keyof typeof sizes;

/** أصناف الزر — تُستخدم أيضًا لتنسيق الروابط كأزرار. */
export function buttonClasses({
  variant = "primary",
  size = "md",
  className,
}: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}) {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors",
    "disabled:pointer-events-none disabled:opacity-50 cursor-pointer select-none",
    variants[variant],
    sizes[size],
    className,
  );
}

export function Button({
  variant,
  size,
  className,
  type = "button",
  ...props
}: React.ComponentProps<"button"> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <button type={type} className={buttonClasses({ variant, size, className })} {...props} />;
}
