"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { LoaderCircle } from "lucide-react";
import type { CreateState } from "@/app/actions/admin";
import { FormNotice } from "@/components/auth-shell";
import { CredentialsCard } from "@/components/credentials-card";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { suggestUsername } from "@/lib/accounts/suggest-username";

/**
 * نموذج إنشاء مدرسة + مديرها (withSchool) أو إضافة مدير لمدرسة موجودة.
 * بعد النجاح تُستبدل الشاشة ببطاقة بيانات الدخول (مرة واحدة فقط).
 */
export function SchoolAdminForm({
  action,
  withSchool,
  schoolName = "",
  submitLabel,
}: {
  action: (state: CreateState, fd: FormData) => Promise<CreateState>;
  withSchool: boolean;
  schoolName?: string;
  submitLabel: string;
}) {
  const [state, setState] = useState<CreateState>(null);
  const [pending, start] = useTransition();
  const [username, setUsername] = useState(withSchool ? "" : suggestUsername(schoolName, "admin2"));
  const [touched, setTouched] = useState(false);
  const f = (state && !state.ok && state.fields) || {};

  if (state?.ok) {
    return (
      <div className="space-y-4">
        <CredentialsCard c={state.credentials} title={withSchool ? "أُنشئت المدرسة وحساب مديرها" : "أُنشئ حساب المدير"} />
        <Link href={`/admin/schools/${state.schoolId}`} className={buttonClasses({ variant: "secondary" })}>
          الانتقال إلى صفحة المدرسة
        </Link>
      </div>
    );
  }

  return (
    <Card>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          start(async () => setState(await action(null, fd)));
        }}
      >
        {state && !state.ok && state.error && <FormNotice>{state.error}</FormNotice>}
        {withSchool && (
          <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
            <Field label="اسم المدرسة" htmlFor="name" required error={f.name}>
              <Input
                id="name"
                name="name"
                required
                aria-invalid={!!f.name}
                onChange={(e) => !touched && setUsername(e.target.value.trim() ? suggestUsername(e.target.value) : "")}
              />
            </Field>
            <Field label="المدينة" htmlFor="city" error={f.city}>
              <Input id="city" name="city" />
            </Field>
          </div>
        )}
        <Field label="اسم المدير" htmlFor="admin_name" required error={f.admin_name}>
          <Input id="admin_name" name="admin_name" required aria-invalid={!!f.admin_name} />
        </Field>
        <Field label="اسم المستخدم" htmlFor="username" hint="مقترح تلقائيًا ويمكن تعديله: أحرف إنجليزية صغيرة وأرقام و . و _" error={f.username}>
          <Input
            id="username"
            name="username"
            dir="ltr"
            className="text-start font-mono"
            autoCapitalize="none"
            spellCheck={false}
            value={username}
            onChange={(e) => {
              setTouched(true);
              setUsername(e.target.value.toLowerCase());
            }}
            aria-invalid={!!f.username}
          />
        </Field>
        <p className="text-sm text-muted">تُولَّد كلمة مرور عشوائية تظهر مرة واحدة بعد الحفظ، ويُطلب من المدير تغييرها عند أول دخول.</p>
        <Button type="submit" size="lg" disabled={pending} className="w-full sm:w-auto">
          {pending && <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden />}
          {pending ? "جارٍ الإنشاء…" : submitLabel}
        </Button>
      </form>
    </Card>
  );
}
