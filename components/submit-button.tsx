"use client";

import { useFormStatus } from "react-dom";
import { LoaderCircle } from "lucide-react";
import { Button, type ButtonSize, type ButtonVariant } from "@/components/ui/button";

/** زر إرسال يعرض حالة الانتظار تلقائيًا داخل أي <form>. */
export function SubmitButton({
  children,
  pendingText = "لحظة…",
  variant,
  size,
  className,
  name,
  value,
}: {
  children: React.ReactNode;
  pendingText?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  name?: string;
  value?: string;
}) {
  const { pending, data } = useFormStatus();
  // عند وجود عدة أزرار في النموذج نفسه، نعرض الانتظار على الزر المضغوط فقط
  const mine = pending && (!name || data?.get(name) === value);
  return (
    <Button type="submit" variant={variant} size={size} className={className} name={name} value={value} disabled={pending} aria-busy={mine}>
      {mine ? (
        <>
          <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden />
          {pendingText}
        </>
      ) : (
        children
      )}
    </Button>
  );
}
