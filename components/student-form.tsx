"use client";

import { startTransition, useActionState, useState } from "react";
import { LoaderCircle, Plus, X } from "lucide-react";
import type { FormState } from "@/app/actions/auth";
import { FormNotice } from "@/components/auth-shell";
import { CollapsibleSection } from "@/components/collapsible-section";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { COMMUNICATION_MODES, NEED_LEVELS, NEED_TYPES } from "@/lib/constants";

export type StudentFormValues = {
  full_name: string;
  birth_date: string;
  gender: "male" | "female" | null;
  enrollment_date: string;
  need_type: string;
  need_level: string | null;
  communication_mode: string | null;
  iep_goals: string[];
  strengths: string | null;
  interests: string | null;
  triggers: string | null;
  sensory_notes: string | null;
  health_notes: string | null;
};

/** قائمة خيارات تضمن ظهور القيمة الحالية حتى لو لم تكن ضمن القائمة الثابتة. */
function withCurrent(options: readonly string[], current: string | null) {
  return current && !options.includes(current) ? [...options, current] : options;
}

export function StudentForm({
  action,
  initial,
  submitLabel,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  initial: StudentFormValues;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const [goals, setGoals] = useState<string[]>(initial.iep_goals.length ? initial.iep_goals : [""]);
  const [gender, setGender] = useState(initial.gender);
  const f = state?.fields ?? {};
  const has = (...keys: string[]) => keys.some((k) => f[k]);

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => formAction(fd));
      }}
    >
      {state?.error && <FormNotice>{state.error}</FormNotice>}

      <CollapsibleSection title="البيانات الأساسية" description="الاسم وتاريخ الميلاد وبداية المتابعة" defaultOpen forceOpen={has("full_name", "birth_date", "enrollment_date")}>
        <Field label="اسم الطالب" htmlFor="full_name" required error={f.full_name}>
          <Input id="full_name" name="full_name" defaultValue={initial.full_name} required aria-invalid={!!f.full_name} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="تاريخ الميلاد" htmlFor="birth_date" required error={f.birth_date}>
            <Input id="birth_date" name="birth_date" type="date" defaultValue={initial.birth_date} required aria-invalid={!!f.birth_date} />
          </Field>
          <Field label="تاريخ بدء المتابعة" htmlFor="enrollment_date" error={f.enrollment_date}>
            <Input id="enrollment_date" name="enrollment_date" type="date" defaultValue={initial.enrollment_date} aria-invalid={!!f.enrollment_date} />
          </Field>
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">الجنس</legend>
          <input type="hidden" name="gender" value={gender ?? ""} />
          <div className="flex gap-2">
            <Chip selected={gender === "male"} onClick={() => setGender(gender === "male" ? null : "male")}>ذكر</Chip>
            <Chip selected={gender === "female"} onClick={() => setGender(gender === "female" ? null : "female")}>أنثى</Chip>
          </div>
        </fieldset>
      </CollapsibleSection>

      <CollapsibleSection title="الاحتياج والتواصل" description="نوع الاحتياج وطريقة التواصل وأهداف الخطة الفردية" defaultOpen forceOpen={has("need_type", "iep_goals")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="نوع الاحتياج" htmlFor="need_type" required error={f.need_type}>
            <Select id="need_type" name="need_type" defaultValue={initial.need_type} required aria-invalid={!!f.need_type}>
              <option value="">اختر…</option>
              {withCurrent(NEED_TYPES, initial.need_type).map((o) => <option key={o} value={o}>{o}</option>)}
            </Select>
          </Field>
          <Field label="الدرجة" htmlFor="need_level">
            <Select id="need_level" name="need_level" defaultValue={initial.need_level ?? ""}>
              <option value="">غير محدد</option>
              {withCurrent(NEED_LEVELS, initial.need_level).map((o) => <option key={o} value={o}>{o}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="طريقة التواصل" htmlFor="communication_mode">
          <Select id="communication_mode" name="communication_mode" defaultValue={initial.communication_mode ?? ""}>
            <option value="">غير محدد</option>
            {withCurrent(COMMUNICATION_MODES, initial.communication_mode).map((o) => <option key={o} value={o}>{o}</option>)}
          </Select>
        </Field>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">أهداف الخطة الفردية</legend>
          <ul className="space-y-2">
            {goals.map((g, i) => (
              <li key={i} className="flex gap-2">
                <Input
                  name="iep_goals"
                  value={g}
                  onChange={(e) => setGoals(goals.map((x, j) => (j === i ? e.target.value : x)))}
                  placeholder={`الهدف ${i + 1}`}
                  aria-label={`الهدف ${i + 1}`}
                />
                {goals.length > 1 && (
                  <Button variant="ghost" size="icon" aria-label={`حذف الهدف ${i + 1}`} onClick={() => setGoals(goals.filter((_, j) => j !== i))}>
                    <X className="h-5 w-5" aria-hidden />
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {goals.length < 15 && (
            <Button variant="soft" className="mt-2" onClick={() => setGoals([...goals, ""])}>
              <Plus className="h-5 w-5" aria-hidden />
              أضف هدفًا
            </Button>
          )}
          {f.iep_goals && <p className="mt-1 text-sm text-gentle-red-ink">{f.iep_goals}</p>}
        </fieldset>
      </CollapsibleSection>

      <CollapsibleSection title="معرفة الطفل" description="ما يساعدنا على فهمه والتعامل معه (اختياري)" forceOpen={has("strengths", "interests", "triggers", "sensory_notes", "health_notes")}>
        <Field label="نقاط القوة" htmlFor="strengths" error={f.strengths}>
          <Textarea id="strengths" name="strengths" rows={2} defaultValue={initial.strengths ?? ""} />
        </Field>
        <Field label="الاهتمامات والمعززات" htmlFor="interests" hint="ما يحبه ويحفّزه" error={f.interests}>
          <Textarea id="interests" name="interests" rows={2} defaultValue={initial.interests ?? ""} />
        </Field>
        <Field label="مثيرات الانزعاج" htmlFor="triggers" error={f.triggers}>
          <Textarea id="triggers" name="triggers" rows={2} defaultValue={initial.triggers ?? ""} />
        </Field>
        <Field label="ملاحظات حسية" htmlFor="sensory_notes" error={f.sensory_notes}>
          <Textarea id="sensory_notes" name="sensory_notes" rows={2} defaultValue={initial.sensory_notes ?? ""} />
        </Field>
        <Field label="ملاحظات صحية" htmlFor="health_notes" hint="اختياري، تُعامل بسرية" error={f.health_notes}>
          <Textarea id="health_notes" name="health_notes" rows={2} defaultValue={initial.health_notes ?? ""} />
        </Field>
      </CollapsibleSection>

      <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={pending}>
        {pending && <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden />}
        {pending ? "جارٍ الحفظ…" : submitLabel}
      </Button>
    </form>
  );
}
