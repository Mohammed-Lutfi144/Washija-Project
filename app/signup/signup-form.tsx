"use client";

import { useActionState, useState } from "react";
import { GraduationCap, HeartHandshake } from "lucide-react";
import { signUp } from "@/app/actions/auth";
import { FormNotice } from "@/components/auth-shell";
import { SubmitButton } from "@/components/submit-button";
import { Field, Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const roles = [
  { value: "teacher", label: "معلم", hint: "أوثّق يوم طلابي", icon: GraduationCap },
  { value: "parent", label: "ولي أمر", hint: "أتابع يوم طفلي", icon: HeartHandshake },
] as const;

export function SignupForm() {
  const [state, action] = useActionState(signUp, null);
  const [role, setRole] = useState<string>("");

  if (state?.message) return <FormNotice tone="info">{state.message}</FormNotice>;

  return (
    <form action={action} className="space-y-4" noValidate>
      {state?.error && <FormNotice>{state.error}</FormNotice>}

      <fieldset>
        <legend className="mb-2 text-sm font-medium">أنا</legend>
        <div className="grid grid-cols-2 gap-3">
          {roles.map((r) => (
            <label
              key={r.value}
              className={cn(
                "flex cursor-pointer flex-col items-center gap-1 rounded-xl border p-4 text-center transition-colors",
                "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/30",
                role === r.value ? "surface-tint border-primary bg-primary-soft" : "border-border hover:bg-bg",
              )}
            >
              <input type="radio" name="role" value={r.value} className="sr-only" checked={role === r.value} onChange={() => setRole(r.value)} />
              <r.icon className={cn("h-6 w-6", role === r.value ? "text-primary" : "text-muted")} aria-hidden />
              <span className="font-medium">{r.label}</span>
              <span className="text-xs text-muted">{r.hint}</span>
            </label>
          ))}
        </div>
        {state?.fields?.role && <p className="mt-1 text-sm text-gentle-red-ink">{state.fields.role}</p>}
      </fieldset>

      <Field label="الاسم" htmlFor="full_name" error={state?.fields?.full_name}>
        <Input id="full_name" name="full_name" autoComplete="name" required aria-invalid={!!state?.fields?.full_name} />
      </Field>
      <Field label="البريد الإلكتروني" htmlFor="email" error={state?.fields?.email}>
        <Input id="email" name="email" type="email" autoComplete="email" dir="ltr" className="text-start" required aria-invalid={!!state?.fields?.email} />
      </Field>
      <Field label="كلمة المرور" htmlFor="password" hint="8 أحرف على الأقل" error={state?.fields?.password}>
        <Input id="password" name="password" type="password" autoComplete="new-password" dir="ltr" className="text-start" required aria-invalid={!!state?.fields?.password} />
      </Field>
      <SubmitButton className="w-full" pendingText="جارٍ إنشاء الحساب…">
        إنشاء الحساب
      </SubmitButton>
    </form>
  );
}
