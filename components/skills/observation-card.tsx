"use client";

import { useState, useTransition } from "react";
import { LoaderCircle, Plus, X } from "lucide-react";
import { saveSkillObservation } from "@/app/actions/skill-observations";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Input, Select, Textarea } from "@/components/ui/input";
import { SkillObservation, type ObservationEnvironment, type ObservationStatus, type PromptType } from "@/lib/contracts/agent";

const PROMPTS: Record<PromptType, string> = {
  verbal: "تذكير لفظي", gesture: "إشارة من شخص", model: "عرض مثال", other: "أخرى",
};
const STATUSES: Record<ObservationStatus, string> = {
  observed: "أتيحت فرص", no_opportunity: "لم تتح فرصة", unobserved: "تعذّرت الملاحظة",
};
const COUNTS = { opportunities: "عدد الفرص", independent: "باستقلالية", prompted: "بعد تلميح" };
const ATTEMPTS = { independent: "طلبها بنفسه", prompted: "طلبها بعد تذكير", none: "لم يستخدم المهارة" };
type Attempt = keyof typeof ATTEMPTS;

const emptyCounts = { opportunities: "", independent: "", prompted: "" };

/** نموذج الملاحظة: المعلم يدخل الأعداد، والأسرة تضيف كل محاولة. الهوية والبيئة يحددهما الخادم. */
export function ObservationCard({ studentSkillId, environment }: { studentSkillId: string; environment: ObservationEnvironment }) {
  const [status, setStatus] = useState<ObservationStatus>("observed");
  const [counts, setCounts] = useState(emptyCounts);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [prompt, setPrompt] = useState<PromptType>("verbal");
  const [context, setContext] = useState("");
  const [note, setNote] = useState("");
  // المعرّف ثابت حتى ينجح الحفظ، فلا تُسجَّل إعادة المحاولة مرتين
  const [requestId, setRequestId] = useState<string | null>(null);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, start] = useTransition();

  const home = environment === "home";
  const observed = status === "observed";
  const filled = home ? attempts.length > 0 : Object.values(counts).every(v => v !== "");
  const totals = !observed ? { opportunities: 0, independent: 0, prompted: 0 } : home
    ? {
        opportunities: attempts.length,
        independent: attempts.filter(a => a === "independent").length,
        prompted: attempts.filter(a => a === "prompted").length,
      }
    : { opportunities: Number(counts.opportunities), independent: Number(counts.independent), prompted: Number(counts.prompted) };
  const value = {
    studentSkillId, status, ...totals, context: context.trim(), note: note.trim() || undefined,
    promptType: totals.prompted > 0 ? prompt : null,
  };
  const valid = (!observed || filled) && SkillObservation.safeParse({ ...value, environment }).success;
  const countsOk = observed && filled && totals.opportunities > 0 &&
    totals.independent + totals.prompted <= totals.opportunities && Object.values(totals).every(n => Number.isInteger(n) && n >= 0);

  const save = () => start(async () => {
    const id = requestId ?? crypto.randomUUID();
    setRequestId(id);
    try {
      const res = await saveSkillObservation({ ...value, requestId: id });
      setResult(res);
      if (res.ok) {
        setCounts(emptyCounts); setAttempts([]); setContext(""); setNote(""); setStatus("observed");
      }
      if (res.ok || "conflict" in res) setRequestId(null);
    } catch {
      setResult({ ok: false, message: "تعذّر الاتصال. احتفظنا بالمدخلات، حاول مرة أخرى." });
    }
  });

  return (
    <form
      noValidate
      data-testid="observation-form"
      className="space-y-4 border-t border-border pt-4"
      onSubmit={e => { e.preventDefault(); if (valid && !pending) save(); }}
      onChange={() => setResult(null)}
    >
      <fieldset>
        <legend className="mb-2 font-medium">{home ? "هل أتيحت فرصة لطلب المساعدة أثناء اللعب اليوم؟" : "ملاحظة اليوم أثناء اللعب"}</legend>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(STATUSES) as ObservationStatus[]).map(s => (
            <Chip key={s} selected={status === s} onClick={() => { setStatus(s); setResult(null); }}>{STATUSES[s]}</Chip>
          ))}
        </div>
      </fieldset>

      {observed && !home && (
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {(Object.keys(COUNTS) as (keyof typeof COUNTS)[]).map(key => (
            <label key={key} className="text-sm font-medium">{COUNTS[key]}
              <Input name={key} type="number" min={0} step={1} inputMode="numeric" className="mt-1" value={counts[key]}
                onChange={e => setCounts({ ...counts, [key]: e.target.value })} />
            </label>
          ))}
        </div>
      )}

      {observed && home && (
        <div className="space-y-3">
          <p className="text-sm text-muted">أضيفوا كل موقف كما حدث. لا تؤخّروا المساعدة لأجل التسجيل.</p>
          <div className="grid gap-2 sm:grid-cols-3">
            {(Object.keys(ATTEMPTS) as Attempt[]).map(a => (
              <Button key={a} variant="secondary" className="px-3 text-sm" onClick={() => { setAttempts([...attempts, a]); setResult(null); }}>
                <Plus className="h-4 w-4" aria-hidden />{ATTEMPTS[a]}
              </Button>
            ))}
          </div>
          {attempts.length > 0 && (
            <ol className="flex flex-wrap gap-2">
              {attempts.map((a, i) => (
                <li key={i}>
                  <button type="button" aria-label={`حذف الموقف ${i + 1}: ${ATTEMPTS[a]}`}
                    className="inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-full bg-primary-soft px-3 text-sm text-primary-ink"
                    onClick={() => setAttempts(attempts.filter((_, j) => j !== i))}>
                    {i + 1}. {ATTEMPTS[a]}<X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}

      {observed && filled && (
        <p role="status" className="rounded-xl bg-primary-soft p-3 text-sm text-primary-ink">
          {countsOk
            ? `الفرص ${totals.opportunities} · باستقلالية ${totals.independent} · بعد تلميح ${totals.prompted} · لم تُستخدم المهارة ${totals.opportunities - totals.independent - totals.prompted}`
            : "أدخل أعدادًا صحيحة، والفرص واحدة على الأقل. لا يتجاوز مجموع المستقل والموجّه عدد الفرص."}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {observed && totals.prompted > 0 && (
          <label className="text-sm font-medium">نوع التلميح
            <Select name="prompt" className="mt-1" value={prompt} onChange={e => setPrompt(e.target.value as PromptType)}>
              {Object.entries(PROMPTS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </Select>
          </label>
        )}
        <label className="text-sm font-medium">سياق اللعب
          <Input name="context" className="mt-1" maxLength={200} value={context} placeholder="مثال: اللعب بالمكعبات" onChange={e => setContext(e.target.value)} />
        </label>
      </div>
      <label className="block text-sm font-medium">ملاحظة خاصة بك (اختياري)
        <Textarea name="note" rows={2} className="mt-1" maxLength={500} value={note} onChange={e => setNote(e.target.value)} />
      </label>

      {result && (
        <p role={result.ok ? "status" : "alert"} data-testid="save-result"
          className={result.ok ? "rounded-xl bg-success-soft p-3 text-success-ink" : "rounded-xl bg-gentle-red-soft p-3 text-gentle-red-ink"}>
          {result.message}
        </p>
      )}
      <Button type="submit" className="w-full sm:w-auto" disabled={!valid || pending} aria-busy={pending}>
        {pending && <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden />}
        {pending ? "جارٍ الحفظ…" : "حفظ الملاحظة"}
      </Button>
    </form>
  );
}
