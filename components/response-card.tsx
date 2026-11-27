"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleCheck, CircleDashed, CircleMinus, LoaderCircle, MessageCircleQuestion, Pencil, PartyPopper } from "lucide-react";
import type { ResponseFormState } from "@/app/actions/responses";
import { FormNotice } from "@/components/auth-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Textarea } from "@/components/ui/input";
import { BEHAVIOR_SCALE, RESPONSE_REASONS, RESPONSE_STATUS, RESPONSE_THANKS, UNCLEAR_REASON } from "@/lib/constants";
import { cn } from "@/lib/utils";

type Status = "done" | "partial" | "not_done";
export type ExistingResponse = { status: Status; reasons: string[]; child_reaction: number | null; note: string | null } | null;

const OPTIONS: { value: Status; icon: typeof CircleCheck; on: string }[] = [
  { value: "done", icon: CircleCheck, on: "border-success bg-success-soft text-success-ink" },
  { value: "partial", icon: CircleMinus, on: "border-warning bg-warning-soft text-warning-ink" },
  { value: "not_done", icon: CircleDashed, on: "border-gentle-red bg-gentle-red-soft text-gentle-red-ink" },
];

function AskAssistant({ title }: { title: string }) {
  const q = `لم أفهم طريقة تنفيذ نشاط «${title}». كيف أطبّقه خطوة بخطوة؟`;
  return (
    <Link
      href={`/parent/assistant?q=${encodeURIComponent(q)}`}
      className="surface-tint mt-4 flex min-h-12 items-center justify-center gap-2 rounded-xl border border-lavender/50 bg-lavender-soft px-4 font-medium text-lavender-ink transition-colors hover:bg-lavender/30"
    >
      <MessageCircleQuestion className="h-5 w-5" aria-hidden />
      اسأل المساعد عن هذا النشاط
    </Link>
  );
}

/** بطاقة «كيف كان النشاط؟» (القسم 6.4-3). */
export function ResponseCard({
  activityTitle,
  existing,
  editable,
  action,
}: {
  activityTitle: string;
  existing: ExistingResponse;
  editable: boolean;
  action: (state: ResponseFormState, formData: FormData) => Promise<ResponseFormState>;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(!existing);
  const [justSaved, setJustSaved] = useState<Status | null>(null);
  const [status, setStatus] = useState<Status | null>(existing?.status ?? null);
  const [reasons, setReasons] = useState<string[]>(existing?.reasons ?? []);
  const [reaction, setReaction] = useState<number | null>(existing?.child_reaction ?? null);
  const [note, setNote] = useState(existing?.note ?? "");
  const [state, setState] = useState<ResponseFormState>(null);
  const [pending, startTransition] = useTransition();

  const submit = (fd: FormData) =>
    startTransition(async () => {
      const res = await action(null, fd);
      setState(res);
      if (res?.ok && status) {
        setJustSaved(status);
        setEditing(false);
        router.refresh();
      }
    });

  const toggleReason = (r: string) => setReasons((rs) => (rs.includes(r) ? rs.filter((x) => x !== r) : [...rs, r]));

  // وضع العرض بعد الإرسال
  if (!editing && existing) {
    const opt = OPTIONS.find((o) => o.value === existing.status)!;
    return (
      <Card>
        <h2 className="text-lg font-semibold">كيف كان النشاط؟</h2>
        {justSaved && (
          <p role="status" className="surface-tint mt-3 flex items-start gap-2 rounded-xl bg-primary-soft p-3 text-primary-ink">
            <PartyPopper className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
            {RESPONSE_THANKS[justSaved]}
          </p>
        )}
        <div className={cn("mt-3 inline-flex items-center gap-2 rounded-xl border px-4 py-2 font-medium", opt.on)}>
          <opt.icon className="h-5 w-5" aria-hidden />
          {RESPONSE_STATUS[existing.status].label}
        </div>
        {existing.reasons.length > 0 && <p className="mt-2 text-muted">السبب: {existing.reasons.join("، ")}</p>}
        {existing.child_reaction && (
          <p className="mt-2 text-muted">تفاعل الطفل: {BEHAVIOR_SCALE.find((b) => b.value === existing.child_reaction)?.emoji} {existing.child_reaction}/5</p>
        )}
        {existing.note && <p className="mt-2">«{existing.note}»</p>}
        {existing.reasons.includes(UNCLEAR_REASON) && <AskAssistant title={activityTitle} />}
        {editable && (
          <Button variant="ghost" className="mt-3" onClick={() => setEditing(true)}>
            <Pencil className="h-4 w-4" aria-hidden />
            تعديل
          </Button>
        )}
      </Card>
    );
  }

  return (
    <Card>
      <h2 className="text-lg font-semibold">كيف كان النشاط؟</h2>
      <p className="text-sm text-muted">اختاروا ما حدث، وأخبرونا بما ترونه مفيدًا.</p>
      <form
        noValidate
        className="mt-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit(new FormData(e.currentTarget));
        }}
      >
        {state?.error && <FormNotice>{state.error}</FormNotice>}
        <input type="hidden" name="status" value={status ?? ""} />
        <input type="hidden" name="child_reaction" value={status === "done" ? (reaction ?? "") : ""} />
        {status !== "done" && reasons.map((r) => <input key={r} type="hidden" name="reasons" value={r} />)}

        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="حالة النشاط">
          {OPTIONS.map((o) => {
            const on = status === o.value;
            return (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setStatus(o.value)}
                className={cn(
                  "flex min-h-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 px-2 text-base font-semibold transition-colors",
                  on ? o.on : "border-border bg-surface hover:bg-bg",
                )}
              >
                <o.icon className="h-7 w-7" aria-hidden />
                {RESPONSE_STATUS[o.value].label}
              </button>
            );
          })}
        </div>

        {(status === "partial" || status === "not_done") && (
          <fieldset className="mt-5">
            <legend className="mb-2 text-sm font-medium">ما السبب؟ (يمكن اختيار أكثر من سبب)</legend>
            <div className="flex flex-wrap gap-2">
              {RESPONSE_REASONS.map((r) => (
                <Chip key={r} selected={reasons.includes(r)} onClick={() => toggleReason(r)}>
                  {r}
                </Chip>
              ))}
            </div>
            {state?.fields?.reasons && <p className="mt-1 text-sm text-gentle-red-ink">{state.fields.reasons}</p>}
            {reasons.includes(UNCLEAR_REASON) && <AskAssistant title={activityTitle} />}
          </fieldset>
        )}

        {status === "done" && (
          <fieldset className="mt-5">
            <legend className="mb-2 text-sm font-medium">كيف تفاعل طفلكم؟ (اختياري)</legend>
            <div className="grid grid-cols-5 gap-2">
              {BEHAVIOR_SCALE.map((b) => (
                <button
                  key={b.value}
                  type="button"
                  aria-pressed={reaction === b.value}
                  aria-label={b.label}
                  onClick={() => setReaction(reaction === b.value ? null : b.value)}
                  className={cn(
                    "flex min-h-14 cursor-pointer flex-col items-center justify-center rounded-xl border text-2xl transition-colors",
                    reaction === b.value ? "border-primary bg-primary-soft" : "border-border hover:bg-bg",
                  )}
                >
                  <span aria-hidden>{b.emoji}</span>
                </button>
              ))}
            </div>
          </fieldset>
        )}

        {status && (
          <div className="mt-5">
            <label htmlFor="note" className="mb-2 block text-sm font-medium">ملاحظة للمعلم (اختياري)</label>
            <Textarea id="note" name="note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثال: أحب النشاط وطلب تكراره" />
          </div>
        )}

        <Button type="submit" size="lg" className="mt-5 w-full" disabled={!status || pending}>
          {pending && <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden />}
          {pending ? "جارٍ الإرسال…" : existing ? "حفظ التعديل" : "أرسل للمعلم"}
        </Button>
        {existing && (
          <Button variant="ghost" className="mt-2 w-full" onClick={() => setEditing(false)}>
            إلغاء
          </Button>
        )}
      </form>
    </Card>
  );
}
