"use client";

import { startTransition, useActionState, useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, CircleAlert, Home, LoaderCircle, RotateCcw, Send, Smile, Star, MessageSquareText } from "lucide-react";
import type { LogFormState } from "@/app/actions/logs";
import { FormNotice } from "@/components/auth-shell";
import { YouTubePreview } from "@/components/youtube-preview";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Field, Input, Textarea } from "@/components/ui/input";
import { BEHAVIOR_SCALE, LOG_CHIPS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { extractYouTubeId } from "@/lib/youtube";

export type LogValues = {
  learned_today: string;
  behavior_notes: string;
  behavior_score: number | null;
  strengths_today: string;
  teacher_notes: string;
  activity_title: string;
  activity_goal: string;
  activity_instructions: string;
  activity_duration: string;
  youtube_url: string;
};

// ---- مسودة في localStorage (كل الوصول داخل try/catch: قد تكون محجوبة) ----
const readDraft = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const writeDraft = (key: string, v: LogValues | null) => {
  try {
    if (v) localStorage.setItem(key, JSON.stringify(v));
    else localStorage.removeItem(key);
  } catch {
    // التخزين غير متاح؛ نكمل دون مسودة
  }
};
const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb);
  return () => window.removeEventListener("storage", cb);
};

/** يضيف عبارة الاقتراح إلى نهاية النص بفاصل مناسب. */
const appendPhrase = (text: string, phrase: string) => {
  const t = text.trimEnd();
  if (!t) return phrase;
  return /[.،؛!؟:]$/.test(t) ? `${t} ${phrase}` : `${t}، ${phrase}`;
};

function Chips({ items, onPick }: { items: readonly string[]; onPick: (p: string) => void }) {
  return (
    <div className="mt-2 flex flex-wrap gap-2" aria-label="اقتراحات سريعة">
      {items.map((p) => (
        <Chip key={p} onClick={() => onPick(p)} className="min-h-9 px-3 text-xs sm:text-sm">
          + {p}
        </Chip>
      ))}
    </div>
  );
}

function SectionTitle({ icon: Icon, children, tone = "text-primary" }: { icon: typeof BookOpen; children: React.ReactNode; tone?: string }) {
  return (
    <h2 className="mb-3 flex items-center gap-2 text-base font-semibold">
      <Icon className={cn("h-5 w-5", tone)} aria-hidden />
      {children}
    </h2>
  );
}

export function LogForm({
  studentId,
  studentName,
  date,
  initial,
  isEdit,
  action,
}: {
  studentId: string;
  studentName: string;
  date: string;
  initial: LogValues;
  isEdit: boolean;
  action: (state: LogFormState, formData: FormData) => Promise<LogFormState>;
}) {
  const router = useRouter();
  const draftKey = `washeeja:log-draft:${studentId}:${date}`;
  const [v, setV] = useState<LogValues>(initial);
  const [touched, setTouched] = useState(false);
  const [state, formAction, pending] = useActionState(action, null);

  const draft = useSyncExternalStore(subscribe, () => readDraft(draftKey), () => null);
  const showRestore = !touched && !!draft && draft !== JSON.stringify(initial);

  const update = <K extends keyof LogValues>(key: K, value: LogValues[K]) => {
    setTouched(true);
    setV((prev) => {
      const next = { ...prev, [key]: value };
      writeDraft(draftKey, next);
      return next;
    });
  };

  // بعد الإرسال الناجح: امسح المسودة وانتقل لمعاينة التقرير
  useEffect(() => {
    if (state?.ok) {
      writeDraft(draftKey, null);
      router.push(`/teacher/reports/${state.logId}?sent=1`);
    }
  }, [state, draftKey, router]);

  const ytId = extractYouTubeId(v.youtube_url);
  const ytInvalid = v.youtube_url.trim() !== "" && !ytId;
  const f = (state && !state.ok && state.fields) || {};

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
      {showRestore && (
        <div role="status" className="surface-tint flex flex-wrap items-center justify-between gap-3 rounded-xl bg-sky-soft px-4 py-3 text-sm">
          <span>لديك مسودة غير مرسلة لهذا اليوم.</span>
          <span className="flex gap-2">
            <Button size="md" variant="secondary" className="h-10" onClick={() => { setV(JSON.parse(draft!)); setTouched(true); }}>
              <RotateCcw className="h-4 w-4" aria-hidden />
              استعِد المسودة
            </Button>
            <Button size="md" variant="ghost" className="h-10" onClick={() => { writeDraft(draftKey, null); setTouched(true); }}>
              تجاهل
            </Button>
          </span>
        </div>
      )}
      {state && !state.ok && state.error && <FormNotice>{state.error}</FormNotice>}

      <Card>
        <SectionTitle icon={BookOpen}>ماذا تعلّم {studentName} اليوم؟ <span className="text-gentle-red-ink" aria-hidden>*</span></SectionTitle>
        <Textarea name="learned_today" aria-label="ماذا تعلّم اليوم" rows={3} value={v.learned_today} onChange={(e) => update("learned_today", e.target.value)} aria-invalid={!!f.learned_today} />
        {f.learned_today && <p className="mt-1 text-sm text-gentle-red-ink">{f.learned_today}</p>}
        <Chips items={LOG_CHIPS.learned_today} onPick={(p) => update("learned_today", appendPhrase(v.learned_today, p))} />
      </Card>

      <Card>
        <SectionTitle icon={Smile} tone="text-sky">كيف كان سلوكه؟ <span className="text-gentle-red-ink" aria-hidden>*</span></SectionTitle>
        <Textarea name="behavior_notes" aria-label="وصف السلوك" rows={3} value={v.behavior_notes} onChange={(e) => update("behavior_notes", e.target.value)} aria-invalid={!!f.behavior_notes} />
        {f.behavior_notes && <p className="mt-1 text-sm text-gentle-red-ink">{f.behavior_notes}</p>}
        <Chips items={LOG_CHIPS.behavior_notes} onPick={(p) => update("behavior_notes", appendPhrase(v.behavior_notes, p))} />

        <fieldset className="mt-5">
          <legend className="mb-2 text-sm font-medium">تقييم السلوك (اختياري)</legend>
          <input type="hidden" name="behavior_score" value={v.behavior_score ?? ""} />
          <div className="grid grid-cols-5 gap-2" role="radiogroup" aria-label="تقييم السلوك">
            {BEHAVIOR_SCALE.map((b) => {
              const on = v.behavior_score === b.value;
              return (
                <button
                  key={b.value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={b.label}
                  onClick={() => update("behavior_score", on ? null : b.value)}
                  className={cn(
                    "flex min-h-16 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border transition-colors",
                    on ? "border-primary bg-primary-soft" : "border-border hover:bg-bg",
                  )}
                >
                  <span className="text-2xl" aria-hidden>{b.emoji}</span>
                  <span className={cn("text-[11px] sm:text-xs", on ? "font-medium text-primary-ink" : "text-muted")}>{b.label}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      </Card>

      <Card tone="accent">
        <SectionTitle icon={Star} tone="text-accent">بماذا تميّز اليوم؟ <span className="text-sm font-normal text-muted">(اختياري)</span></SectionTitle>
        <Textarea name="strengths_today" aria-label="التميز اليوم" rows={2} value={v.strengths_today} onChange={(e) => update("strengths_today", e.target.value)} className="bg-surface" />
        <Chips items={LOG_CHIPS.strengths_today} onPick={(p) => update("strengths_today", appendPhrase(v.strengths_today, p))} />
      </Card>

      <Card>
        <SectionTitle icon={MessageSquareText}>ملاحظة للأهل <span className="text-sm font-normal text-muted">(اختياري)</span></SectionTitle>
        <Textarea name="teacher_notes" aria-label="ملاحظة للأهل" rows={2} value={v.teacher_notes} onChange={(e) => update("teacher_notes", e.target.value)} />
        <Chips items={LOG_CHIPS.teacher_notes} onPick={(p) => update("teacher_notes", appendPhrase(v.teacher_notes, p))} />
      </Card>

      <Card tone="primary">
        <SectionTitle icon={Home}>النشاط المنزلي</SectionTitle>
        <div className="space-y-4">
          <Field label="عنوان النشاط" htmlFor="activity_title" error={f.activity_title}>
            <Input id="activity_title" name="activity_title" value={v.activity_title} onChange={(e) => update("activity_title", e.target.value)} placeholder="مثال: مطابقة الجوارب" aria-invalid={!!f.activity_title} />
          </Field>
          <Field label="الهدف من النشاط" htmlFor="activity_goal">
            <Input id="activity_goal" name="activity_goal" value={v.activity_goal} onChange={(e) => update("activity_goal", e.target.value)} placeholder="مثال: تقوية المطابقة البصرية" />
          </Field>
          <Field label="طريقة التنفيذ" htmlFor="activity_instructions" hint="اكتب كل خطوة في سطر" error={f.activity_instructions}>
            <Textarea id="activity_instructions" name="activity_instructions" rows={4} value={v.activity_instructions} onChange={(e) => update("activity_instructions", e.target.value)} aria-invalid={!!f.activity_instructions} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
            <Field label="المدة (دقيقة)" htmlFor="activity_duration" error={f.activity_duration}>
              <Input id="activity_duration" name="activity_duration" type="number" inputMode="numeric" min={1} max={240} value={v.activity_duration} onChange={(e) => update("activity_duration", e.target.value)} aria-invalid={!!f.activity_duration} />
            </Field>
            <Field
              label="رابط فيديو يوتيوب (اختياري)"
              htmlFor="youtube_url"
              error={f.youtube_url ?? (ytInvalid ? "الرابط غير صالح. يقبل youtube.com/watch و youtu.be و youtube.com/shorts" : undefined)}
            >
              <Input id="youtube_url" name="youtube_url" type="url" dir="ltr" className="text-start" placeholder="https://youtu.be/…" value={v.youtube_url} onChange={(e) => update("youtube_url", e.target.value)} aria-invalid={ytInvalid || !!f.youtube_url} />
            </Field>
          </div>
          {ytId && <YouTubePreview id={ytId} title={v.activity_title || undefined} />}
        </div>
      </Card>

      <div className="sticky bottom-0 -mx-4 border-t border-border bg-bg/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
        {ytInvalid && (
          <p className="mb-2 flex items-center gap-1 text-sm text-gentle-red-ink">
            <CircleAlert className="h-4 w-4" aria-hidden />
            صحّح رابط الفيديو أو احذفه قبل الإرسال.
          </p>
        )}
        <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={pending || ytInvalid}>
          {pending ? <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden /> : <Send className="h-5 w-5 -scale-x-100" aria-hidden />}
          {pending ? "جارٍ كتابة التقرير وإرساله…" : isEdit ? "حفظ التعديل وإرسال للأهل" : "أرسل للأهل"}
        </Button>
      </div>
    </form>
  );
}
