"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Pencil, X } from "lucide-react";
import type { ReportEditState } from "@/app/actions/reports";
import { FormNotice } from "@/components/auth-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/input";
import type { ReportContent } from "@/lib/reports/types";

/** تحرير نص التقرير قبل/بعد الإرسال. الخطوات والأدوات: سطر لكل عنصر. */
export function ReportEditor({
  content,
  action,
}: {
  content: ReportContent;
  action: (state: ReportEditState, formData: FormData) => Promise<ReportEditState>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<ReportEditState>(null);
  const [pending, startTransition] = useTransition();
  const f = state?.fields ?? {};
  const a = content.activity;

  const submit = (fd: FormData) =>
    startTransition(async () => {
      const res = await action(null, fd);
      setState(res);
      if (res?.ok) {
        setOpen(false);
        router.refresh();
      }
    });

  if (!open) {
    return (
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <Pencil className="h-5 w-5" aria-hidden />
        تعديل نص التقرير
      </Button>
    );
  }

  return (
    <Card>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold">تعديل التقرير</h2>
        <Button variant="ghost" size="icon" aria-label="إغلاق" onClick={() => setOpen(false)}>
          <X className="h-5 w-5" aria-hidden />
        </Button>
      </div>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit(new FormData(e.currentTarget));
        }}
      >
        {state?.error && <FormNotice>{state.error}</FormNotice>}
        <Field label="الافتتاحية" htmlFor="greeting" error={f.greeting}>
          <Textarea id="greeting" name="greeting" rows={2} defaultValue={content.greeting} />
        </Field>
        <Field label="ماذا تعلّم" htmlFor="learned" error={f.learned}>
          <Textarea id="learned" name="learned" rows={2} defaultValue={content.learned} />
        </Field>
        <Field label="كيف كان يومه" htmlFor="behavior" error={f.behavior}>
          <Textarea id="behavior" name="behavior" rows={2} defaultValue={content.behavior} />
        </Field>
        <Field label="نجمة اليوم (اختياري)" htmlFor="highlight" error={f.highlight}>
          <Textarea id="highlight" name="highlight" rows={2} defaultValue={content.highlight ?? ""} />
        </Field>
        <Field label="رسالة المعلم (اختياري)" htmlFor="teacher_message" error={f.teacher_message}>
          <Textarea id="teacher_message" name="teacher_message" rows={2} defaultValue={content.teacher_message ?? ""} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
          <Field label="عنوان النشاط" htmlFor="title" error={f.title}>
            <Input id="title" name="title" defaultValue={a.title} />
          </Field>
          <Field label="المدة (دقيقة)" htmlFor="duration_minutes" error={f.duration_minutes}>
            <Input id="duration_minutes" name="duration_minutes" type="number" min={1} max={240} defaultValue={a.duration_minutes ?? ""} />
          </Field>
        </div>
        <Field label="الهدف ببساطة" htmlFor="why" error={f.why}>
          <Input id="why" name="why" defaultValue={a.why} />
        </Field>
        <Field label="الخطوات" htmlFor="steps" hint="خطوة في كل سطر" error={f.steps}>
          <Textarea id="steps" name="steps" rows={5} defaultValue={a.steps.join("\n")} />
        </Field>
        <Field label="الأدوات" htmlFor="materials" hint="أداة في كل سطر (اختياري)" error={f.materials}>
          <Textarea id="materials" name="materials" rows={3} defaultValue={a.materials.join("\n")} />
        </Field>
        <Field label="نصيحة" htmlFor="tip" error={f.tip}>
          <Input id="tip" name="tip" defaultValue={a.tip} />
        </Field>
        <Field label="جملة التشجيع" htmlFor="encouragement" error={f.encouragement}>
          <Input id="encouragement" name="encouragement" defaultValue={content.encouragement} />
        </Field>
        <Button type="submit" disabled={pending} className="w-full sm:w-auto">
          {pending && <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden />}
          {pending ? "جارٍ الحفظ…" : "حفظ التعديل"}
        </Button>
      </form>
    </Card>
  );
}
