"use client";

import { useActionState } from "react";
import { changePassword } from "@/app/actions/auth";
import { FormNotice } from "@/components/auth-shell";
import { SubmitButton } from "@/components/submit-button";
import { Field, Input } from "@/components/ui/input";

export function ChangePasswordForm() {
  const [state, action] = useActionState(changePassword, null);
  return (
    <form action={action} className="space-y-4" noValidate>
      {state?.error && <FormNotice>{state.error}</FormNotice>}
      <Field label="كلمة المرور الجديدة" htmlFor="password" hint="10 خانات على الأقل، أحرف وأرقام" error={state?.fields?.password}>
        <Input id="password" name="password" type="password" autoComplete="new-password" dir="ltr" className="text-start" required aria-invalid={!!state?.fields?.password} />
      </Field>
      <Field label="تأكيد كلمة المرور" htmlFor="confirm" error={state?.fields?.confirm}>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" dir="ltr" className="text-start" required aria-invalid={!!state?.fields?.confirm} />
      </Field>
      <SubmitButton className="w-full" pendingText="جارٍ الحفظ…">
        حفظ كلمة المرور
      </SubmitButton>
    </form>
  );
}
