"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { signIn } from "@/app/actions/auth";
import { FormNotice } from "@/components/auth-shell";
import { SubmitButton } from "@/components/submit-button";
import { Field, Input } from "@/components/ui/input";

const urlErrors: Record<string, string> = {
  demo: "تعذّر الدخول التجريبي الآن. تأكد من تهيئة حسابات العرض.",
  confirm: "رابط التأكيد غير صالح أو منتهي، حاول تسجيل الدخول.",
};

export function LoginForm() {
  const params = useSearchParams();
  const [state, action] = useActionState(signIn, null);
  const urlError = urlErrors[params.get("error") ?? ""];

  return (
    <form action={action} className="space-y-4" noValidate>
      {(state?.error || urlError) && <FormNotice>{state?.error ?? urlError}</FormNotice>}
      <input type="hidden" name="next" value={params.get("next") ?? ""} />
      <Field label="البريد الإلكتروني" htmlFor="email" error={state?.fields?.email}>
        <Input id="email" name="email" type="email" autoComplete="email" dir="ltr" className="text-start" required aria-invalid={!!state?.fields?.email} />
      </Field>
      <Field label="كلمة المرور" htmlFor="password" error={state?.fields?.password}>
        <Input id="password" name="password" type="password" autoComplete="current-password" dir="ltr" className="text-start" required aria-invalid={!!state?.fields?.password} />
      </Field>
      <SubmitButton className="w-full" pendingText="جارٍ الدخول…">
        دخول
      </SubmitButton>
    </form>
  );
}
