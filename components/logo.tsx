import Image from "next/image";
import rose from "@/public/brand/logo-rose.png";
import white from "@/public/brand/logo-white.png";
import { cn } from "@/lib/utils";

/**
 * شعار وَشيجة.
 *  - rose: الكتابة والزهور بلون primary على خلفية شفافة (الأشرطة البيضاء).
 *  - white: الشعار الأصلي (أبيض) فوق خلفية brand-pink — يطابق logo-on-pink.png بلا حواف.
 * الارتفاع بالبكسل يحدد الحجم؛ العرض يتبع نسبة الصورة.
 */
export function Logo({
  variant = "rose",
  height = 36,
  className,
  priority = false,
}: {
  variant?: "rose" | "white";
  height?: number;
  className?: string;
  priority?: boolean;
}) {
  const src = variant === "white" ? white : rose;
  return (
    <Image
      src={src}
      alt="وَشيجة · Washijah"
      height={height}
      width={Math.round((height * src.width) / src.height)}
      priority={priority}
      className={cn("h-auto select-none", className)}
    />
  );
}
