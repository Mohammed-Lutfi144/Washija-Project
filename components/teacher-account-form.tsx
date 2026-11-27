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

/** إنشاء حساب معلم: اسم مستخدم مقترح من الاسم، ثم بطاقة بيانات الدخول (مرة واحدة). */
export function TeacherAccountForm({ action }: { action: (s: CreateState, fd: FormData) => Promise<CreateState> }) {
  const [state, setState] = useState<CreateState>(null);
  const [pending, start] = useTransition();
  const [username, setUsername] = useState("");
  const [touched, setTouched] = useState(false);
  const f = (state && !state.ok && state.fields) || {};

  if (state?.ok) {
    return (
      <div className="space-y-4">
        <CredentialsCard c={state.credentials} title="أُنشئ حساب المعلم" />
        <div className="flex flex-wrap gap-2">
          <Link href={`/school/teachers/${state.schoolId}`} className={buttonClasses({ variant: "secondary" })}>صفحة المعلم</Link>
          <Link href="/school/teachers" className={buttonClasses({ variant: "ghost" })}>قائمة المعلمين</Link>
        </div>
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
        <Field label="اسم المعلم" htmlFor="full_name" required error={f.full_name}>
          <Input
            id="full_name"
            name="full_name"
            required
            aria-invalid={!!f.full_name}
            onChange={(e) => !touched && setUsername(e.target.value.trim() ? suggestUsername(e.target.value, "") : "")}
          />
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
        <p className="text-sm text-muted">تُولَّد كلمة مرور عشوائية تظهر مرة واحدة بعد الحفظ، ويُطلب من المعلم تغييرها عند أول دخول.</p>
        <Button type="submit" size="lg" disabled={pending} className="w-full sm:w-auto">
          {pending && <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden />}
          {pending ? "جارٍ الإنشاء…" : "إنشاء حساب المعلم"}
        </Button>
      </form>
    </Card>
  );
}
