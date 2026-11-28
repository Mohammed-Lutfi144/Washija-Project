"use client";

import { startTransition, useActionState, useState } from "react";
import Link from "next/link";
import { CircleCheck, LoaderCircle, Plus, X } from "lucide-react";
import { issueParentLink } from "@/app/actions/invites";
import type { StudentFormState } from "@/app/actions/students";
import { FormNotice } from "@/components/auth-shell";
import { CollapsibleSection } from "@/components/collapsible-section";
import { ParentInviteCard } from "@/components/parent-invite-card";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
  guardian_name: string | null;
  guardian_relation: string | null;
};

const RELATIONS = ["أم", "أب", "أخرى"] as const;

/** قائمة خيارات تضمن ظهور القيمة الحالية حتى لو لم تكن ضمن القائمة الثابتة. */
function withCurrent(options: readonly string[], current: string | null) {
  return current && !options.includes(current) ? [...options, current] : options;
}

/**
 * نموذج الطالب بمستويين (PLAN-ACCOUNTS 6): أساسي إلزامي سريع، وتفاصيل اختيارية قابلة للطي.
 * عند الإضافة: تُستبدل الشاشة بـ«دعوة ولي الأمر».
 */
export function StudentForm({
  action,
  initial,
  submitLabel,
}: {
  action: (state: StudentFormState, formData: FormData) => Promise<StudentFormState>;
  initial: StudentFormValues;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const [goals, setGoals] = useState<string[]>(initial.iep_goals.length ? initial.iep_goals : [""]);
  const [gender, setGender] = useState(initial.gender);
  const [relation, setRelation] = useState(initial.guardian_relation);
  const f = (state && !state.ok && state.fields) || {};
  const has = (...keys: string[]) => keys.some((k) => f[k]);

  if (state?.ok) {
    return (
      <div className="space-y-4">
        <p role="status" className="flex items-center gap-2 rounded-xl bg-success-soft px-4 py-3 text-success-ink">
          <CircleCheck className="h-5 w-5 shrink-0" aria-hidden />
          حُفظ الطالب. الآن ادعُ ولي الأمر ليتابع يومه.
        </p>
        {state.invite ? (
          <ParentInviteCard link={state.invite} regenerate={issueParentLink.bind(null, state.studentId, "join", undefined)} />
        ) : (
          <Card className="text-muted">تعذّر إنشاء رابط الدعوة الآن؛ يمكنك إنشاؤه من صفحة الطالب.</Card>
        )}
        <Link href={`/teacher/students/${state.studentId}`} className={buttonClasses({ variant: "secondary" })}>
          الانتقال إلى صفحة الطالب
        </Link>
      </div>
    );
  }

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
      {state && !state.ok && state.error && <FormNotice>{state.error}</FormNotice>}

      <Card className="space-y-4">
        <div>
          <h2 className="font-semibold">الأساسي</h2>
          <p className="text-sm text-muted">خمس خانات فقط، ويمكن إكمال الملف لاحقًا.</p>
        </div>
        <Field label="اسم الطالب" htmlFor="full_name" required error={f.full_name}>
          <Input id="full_name" name="full_name" defaultValue={initial.full_name} required aria-invalid={!!f.full_name} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="تاريخ الميلاد" htmlFor="birth_date" required error={f.birth_date}>
            <Input id="birth_date" name="birth_date" type="date" defaultValue={initial.birth_date} required aria-invalid={!!f.birth_date} />
          </Field>
          <Field label="نوع الاحتياج" htmlFor="need_type" required error={f.need_type}>
            <Select id="need_type" name="need_type" defaultValue={initial.need_type} required aria-invalid={!!f.need_type}>
              <option value="">اختر…</option>
              {withCurrent(NEED_TYPES, initial.need_type).map((o) => <option key={o} value={o}>{o}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="اسم ولي الأمر" htmlFor="guardian_name" required error={f.guardian_name}>
          <Input id="guardian_name" name="guardian_name" defaultValue={initial.guardian_name ?? ""} required aria-invalid={!!f.guardian_name} />
        </Field>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">
            صلة القرابة<span className="ms-1 text-gentle-red-ink" aria-hidden>*</span>
          </legend>
          <input type="hidden" name="guardian_relation" value={relation ?? ""} />
          <div className="flex gap-2" role="radiogroup" aria-label="صلة القرابة">
            {RELATIONS.map((r) => (
              <Chip key={r} selected={relation === r} onClick={() => setRelation(r)} role="radio" aria-checked={relation === r}>
                {r}
              </Chip>
            ))}
          </div>
          {f.guardian_relation && <p className="mt-1 text-sm text-gentle-red-ink">{f.guardian_relation}</p>}
        </fieldset>
      </Card>

      <CollapsibleSection
        title="تفاصيل الملف (اختياري)"
        description="بداية المتابعة، الدرجة، التواصل، أهداف الخطة، ومعرفة الطفل"
        forceOpen={has("enrollment_date", "iep_goals", "strengths", "interests", "triggers", "sensory_notes", "health_notes")}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="تاريخ بدء المتابعة" htmlFor="enrollment_date" error={f.enrollment_date}>
            <Input id="enrollment_date" name="enrollment_date" type="date" defaultValue={initial.enrollment_date} aria-invalid={!!f.enrollment_date} />
          </Field>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">الجنس</legend>
            <input type="hidden" name="gender" value={gender ?? ""} />
            <div className="flex gap-2">
              <Chip selected={gender === "male"} onClick={() => setGender(gender === "male" ? null : "male")}>ذكر</Chip>
              <Chip selected={gender === "female"} onClick={() => setGender(gender === "female" ? null : "female")}>أنثى</Chip>
            </div>
          </fieldset>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="درجة الاحتياج" htmlFor="need_level">
            <Select id="need_level" name="need_level" defaultValue={initial.need_level ?? ""}>
              <option value="">غير محدد</option>
              {withCurrent(NEED_LEVELS, initial.need_level).map((o) => <option key={o} value={o}>{o}</option>)}
            </Select>
          </Field>
          <Field label="طريقة التواصل" htmlFor="communication_mode">
            <Select id="communication_mode" name="communication_mode" defaultValue={initial.communication_mode ?? ""}>
              <option value="">غير محدد</option>
              {withCurrent(COMMUNICATION_MODES, initial.communication_mode).map((o) => <option key={o} value={o}>{o}</option>)}
            </Select>
          </Field>
        </div>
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
