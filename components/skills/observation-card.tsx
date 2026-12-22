"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { home, sami, school, target } from "@/lib/agent/demo-data";
import { SkillObservation } from "@/lib/contracts/agent";

function TeacherFields() {
  const [counts, setCounts] = useState({
    opportunities: String(school.opportunities), independent: String(school.independent), prompted: String(school.prompted),
  });
  const [prompt, setPrompt] = useState("verbal");
  const [context, setContext] = useState(school.context);
  const labels = { opportunities: "عدد الفرص", independent: "بشكل مستقل", prompted: "بعد تلميح" };
  const opportunities = Number(counts.opportunities);
  const independent = Number(counts.independent);
  const prompted = Number(counts.prompted);
  const valid = Object.values(counts).every(Boolean) && SkillObservation.safeParse({
    ...school, opportunities, independent, prompted, promptType: prompted ? prompt : null,
    status: opportunities ? "observed" : "no_opportunity", context,
  }).success;

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        {(Object.keys(labels) as (keyof typeof counts)[]).map(key => (
          <label key={key}>{labels[key]}
            <Input type="number" min={0} inputMode="numeric" value={counts[key]}
              onChange={e => setCounts({ ...counts, [key]: e.target.value })} />
          </label>
        ))}
      </div>
      <p role="status" className="rounded-xl bg-primary-soft p-3 text-primary-ink">
        {!valid ? "أدخل سياق النشاط وأعدادًا صحيحة غير سالبة. لا يتجاوز مجموع النجاحات عدد الفرص."
          : opportunities ? "لم يستخدم المهارة: " + (opportunities - independent - prompted) : "لم تتح فرصة للقياس"}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>نوع المساعدة
          <Select disabled={!prompted} value={prompted ? prompt : ""} onChange={e => setPrompt(e.target.value)}>
            <option value="" disabled>دون تلميح</option>
            <option value="verbal">تذكير لفظي</option>
            <option value="gesture">إشارة من شخص</option>
            <option value="model">عرض مثال</option>
            <option value="other">أخرى</option>
          </Select>
        </label>
        <label>سياق النشاط<Input value={context} onChange={e => setContext(e.target.value)} /></label>
      </div>
    </>
  );
}

const choices = ["قام بها بنفسه", "قام بها بعد تذكير", "لم يستخدم المهارة", "لم تتح فرصة", "لم أتمكن من الملاحظة"];

function FamilyFields() {
  const [attempts, setAttempts] = useState<number[]>([-1]);
  const last = attempts.at(-1)!;
  return (
    <>
      <p className="text-sm text-muted">مثال المنزل من {home.opportunities} فرص · {home.independent} مستقلة و{home.prompted} بعد تذكير</p>
      {attempts.map((value, i) => (
        <fieldset key={i} className="grid min-w-0 gap-2 sm:grid-cols-2">
          <legend className="mb-2 font-semibold">{i ? "المحاولة " + (i + 1) : "هل أتيحت فرصة اليوم؟"}</legend>
          {choices.map((label, index) => (
            <label key={label} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-border px-3 has-checked:bg-primary-soft">
              <input type="radio" name={"attempt-" + i} checked={value === index}
                onChange={() => setAttempts(attempts.map((v, j) => i === j ? index : v))} />
              {label}
            </label>
          ))}
        </fieldset>
      ))}
      <p role="status">الفرص الملحوظة: {attempts.filter(v => v >= 0 && v < 3).length} · المستقلة: {attempts.filter(v => v === 0).length}</p>
      <Button type="button" variant="soft" disabled={last < 0} onClick={() => setAttempts([...attempts, -1])}>إضافة محاولة أخرى</Button>
    </>
  );
}

export function ObservationCard({ environment }: { environment: SkillObservation["environment"] }) {
  return (
    <Card className="space-y-4">
      <p className="text-sm font-medium text-primary-ink">تجربة · {sami.name} ({sami.age} سنوات) · التعديلات مؤقتة وتُمسح عند تحديث الصفحة</p>
      <CardTitle>{target.skill.name}</CardTitle>
      <p>{target.skill.definition}</p>
      {environment === "school" ? <TeacherFields /> : <FamilyFields />}
      <label className="block">ملاحظة اختيارية<Textarea rows={2} maxLength={500} placeholder="استخدم بيانات افتراضية فقط" /></label>
    </Card>
  );
}
