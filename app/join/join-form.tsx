"use client";

import { useActionState } from "react";
import { joinWithInvite } from "@/app/actions/auth";
import { FormNotice } from "@/components/auth-shell";
import { SubmitButton } from "@/components/submit-button";
import { Field, Input, Select } from "@/components/ui/input";

export function JoinForm() {
  const [state, action] = useActionState(joinWithInvite, null);

  return (
    <form action={action} className="space-y-4" noValidate>
      {state?.error && <FormNotice>{state.error}</FormNotice>}
      <Field label="رمز الدعوة" htmlFor="code" error={state?.fields?.code}>
        <Input
          id="code"
          name="code"
          dir="ltr"
          maxLength={6}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="ABC234"
          className="h-14 text-center text-2xl font-semibold uppercase tracking-[0.4em]"
          required
          aria-invalid={!!state?.fields?.code}
        />
      </Field>
      <Field label="صلتك بالطفل" htmlFor="relation">
        <Select id="relation" name="relation" defaultValue="">
          <option value="">اختر (اختياري)</option>
          <option value="أم">أم</option>
          <option value="أب">أب</option>
          <option value="أخرى">أخرى</option>
        </Select>
      </Field>
      <SubmitButton className="w-full" pendingText="جارٍ الربط…">
        اربط الحساب
      </SubmitButton>
    </form>
  );
}
