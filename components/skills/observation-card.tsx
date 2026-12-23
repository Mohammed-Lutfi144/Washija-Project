"use client";

import { useState, useTransition } from "react";
import { LoaderCircle, Plus, X } from "lucide-react";
import { saveSkillObservation } from "@/app/actions/skill-observations";
import { Failure, SlowNotice } from "@/components/skills/failure";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Input, Select, Textarea } from "@/components/ui/input";
import { dict, type Lang } from "@/lib/i18n";
import { SkillObservation, type ObservationEnvironment, type ObservationStatus, type PromptType } from "@/lib/contracts/agent";

const STATUSES: ObservationStatus[] = ["observed", "no_opportunity", "unobserved"];
const COUNTS = ["opportunities", "independent", "prompted"] as const;
const ATTEMPTS = ["independent", "prompted", "none"] as const;
type Attempt = (typeof ATTEMPTS)[number];

const emptyCounts = { opportunities: "", independent: "", prompted: "" };

/** نموذج الملاحظة: المعلم يدخل الأعداد، والأسرة تضيف كل محاولة. الهوية والبيئة يحددهما الخادم. */
export function ObservationCard({ studentSkillId, environment, lang }: { studentSkillId: string; environment: ObservationEnvironment; lang: Lang }) {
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

  const t = dict(lang).observe, messages = dict(lang).messages;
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
      setResult({ ok: res.ok, message: messages[res.code] });
      if (res.ok) {
        setCounts(emptyCounts); setAttempts([]); setContext(""); setNote(""); setStatus("observed");
        // على الهاتف خطوات الوكيل أسفل النموذج: ننتقل إليها لتظهر أثناء عمله
        if (!home) document.getElementById("agent-run")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      if (res.ok || "conflict" in res) setRequestId(null);
    } catch {
      setResult({ ok: false, message: messages.network });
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
        <legend className="mb-2 font-medium">{home ? t.homeTitle : t.schoolTitle}</legend>
        <div className="flex flex-wrap gap-2">
          {STATUSES.map(s => (
            <Chip key={s} selected={status === s} onClick={() => { setStatus(s); setResult(null); }}>{t.statuses[s]}</Chip>
          ))}
        </div>
      </fieldset>

      {observed && !home && (
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {COUNTS.map(key => (
            <label key={key} className="text-sm font-medium">{t.counts[key]}
              <Input name={key} type="number" min={0} step={1} inputMode="numeric" className="mt-1" value={counts[key]}
                onChange={e => setCounts({ ...counts, [key]: e.target.value })} />
            </label>
          ))}
        </div>
      )}

      {observed && home && (
        <div className="space-y-3">
          <p className="text-sm text-muted">{t.homeHint}</p>
          <div className="grid gap-2 sm:grid-cols-3">
            {ATTEMPTS.map(a => (
              <Button key={a} variant="secondary" className="px-3 text-sm" onClick={() => { setAttempts([...attempts, a]); setResult(null); }}>
                <Plus className="h-4 w-4" aria-hidden />{t.attempts[a]}
              </Button>
            ))}
          </div>
          {attempts.length > 0 && (
            <ol className="flex flex-wrap gap-2">
              {attempts.map((a, i) => (
                <li key={i}>
                  <button type="button" aria-label={t.remove(i + 1, t.attempts[a])}
                    className="inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-full bg-primary-soft px-3 text-sm text-primary-ink"
                    onClick={() => setAttempts(attempts.filter((_, j) => j !== i))}>
                    {i + 1}. {t.attempts[a]}<X className="h-3.5 w-3.5" aria-hidden />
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
            ? t.summary(totals.opportunities, totals.independent, totals.prompted)
            : t.invalid}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {observed && totals.prompted > 0 && (
          <label className="text-sm font-medium">{t.prompt}
            <Select name="prompt" className="mt-1" value={prompt} onChange={e => setPrompt(e.target.value as PromptType)}>
              {Object.entries(t.prompts).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </Select>
          </label>
        )}
        <label className="text-sm font-medium">{t.context}
          <Input name="context" className="mt-1" maxLength={200} value={context} placeholder={t.contextHint} onChange={e => setContext(e.target.value)} />
        </label>
      </div>
      <label className="block text-sm font-medium">{t.note}
        <Textarea name="note" rows={2} className="mt-1" maxLength={500} value={note} onChange={e => setNote(e.target.value)} />
      </label>

      {result && (
        result.ok ? <p role="status" data-testid="save-result" className="rounded-xl bg-success-soft p-3 text-success-ink">{result.message}</p>
          : <Failure testId="save-result" text={result.message} lang={lang} onRetry={valid && !pending ? save : undefined} />
      )}
      {pending && <SlowNotice lang={lang} />}
      <Button type="submit" className="w-full sm:w-auto" disabled={!valid || pending} aria-busy={pending}>
        {pending && <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden />}
        {pending ? t.saving : t.save}
      </Button>
    </form>
  );
}
