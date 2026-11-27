"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { HeartHandshake } from "lucide-react";
import { signIn } from "@/app/actions/auth";
import { FormNotice } from "@/components/auth-shell";
import { SubmitButton } from "@/components/submit-button";
import { Field, Input } from "@/components/ui/input";

const urlErrors: Record<string, string> = {
  demo: "تعذّر الدخول التجريبي الآن. تأكد من تهيئة حسابات العرض.",
  inactive: "هذا الحساب أو مدرسته موقوف حاليًا. تواصل مع الإدارة.",
};

export function LoginForm() {
  const params = useSearchParams();
  const [state, action] = useActionState(signIn, null);
  const urlError = urlErrors[params.get("error") ?? ""];
  const next = params.get("next") ?? "";

  return (
    <form action={action} className="space-y-4" noValidate>
      {next.startsWith("/parent") && (
        <div role="status" className="surface-tint mb-4 flex gap-3 rounded-xl bg-primary-soft p-4 text-sm">
          <HeartHandshake className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
          <p>
            <span className="block font-semibold">ولي أمر؟</span>
            اطلبوا من معلم طفلكم رابط دخول جديدًا، وافتحوه من هذا الجهاز لتبقوا داخلين.
          </p>
        </div>
      )}
      {(state?.error || urlError) && <FormNotice>{state?.error ?? urlError}</FormNotice>}
      <input type="hidden" name="next" value={next} />
      <Field label="اسم المستخدم" htmlFor="username">
        <Input
          id="username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          dir="ltr"
          className="text-start"
          required
        />
      </Field>
      <Field label="كلمة المرور" htmlFor="password">
        <Input id="password" name="password" type="password" autoComplete="current-password" dir="ltr" className="text-start" required />
      </Field>
      <SubmitButton className="w-full" pendingText="جارٍ الدخول…">
        دخول
      </SubmitButton>
    </form>
  );
}
