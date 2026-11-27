"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Check, Infinity as InfinityIcon, LoaderCircle, Pencil, Quote, X } from "lucide-react";
import type { ReviewState } from "@/app/actions/patterns";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { PATTERN_CATEGORY, PATTERN_SCOPE } from "@/lib/constants";
import { formatArabicDate } from "@/lib/dates";

export type PatternView = {
  id: string;
  student_id: string;
  student_name?: string;
  scope: keyof typeof PATTERN_SCOPE;
  category: keyof typeof PATTERN_CATEGORY;
  title: string;
  description: string;
  evidence: { date: string; log_id: string; quote: string }[];
  confidence: number | null;
  is_persistent: boolean;
  first_seen: string | null;
  last_seen: string | null;
  occurrences: number | null;
  status: "pending" | "approved" | "rejected";
  teacher_comment: string | null;
};

const shortDate = (d: string) => formatArabicDate(d, { day: "numeric", month: "long" });

/** بطاقة نمط للمعلم (القسم 6.6): الأدلة بتواريخ تفتح السجل، الثقة، شارة الدوام، واعتماد/تعديل/رفض. */
export function PatternCard({
  p,
  review,
}: {
  p: PatternView;
  review: (id: string, fd: FormData) => Promise<ReviewState>;
}) {
  const [mode, setMode] = useState<"view" | "edit" | "reject">("view");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const cat = PATTERN_CATEGORY[p.category];
  const shown = p.evidence.slice(0, 6);

  const submit = (fd: FormData) =>
    start(async () => {
      const res = await review(p.id, fd);
      if (res?.error) setError(res.error);
      else setMode("view");
    });

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {p.student_name && <span className="me-1 font-semibold">{p.student_name}</span>}
        <Badge tone={cat.tone}>{cat.label}</Badge>
        <Badge>{PATTERN_SCOPE[p.scope]}</Badge>
        {p.is_persistent && (
          <Badge tone="primary">
            <InfinityIcon className="h-3.5 w-3.5" aria-hidden />
            نمط دائم منذ البداية
          </Badge>
        )}
        {p.status === "approved" && <Badge tone="success">معتمد</Badge>}
        {p.status === "rejected" && <Badge tone="gentle">مرفوض</Badge>}
      </div>

      {mode === "edit" ? (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit(new FormData(e.currentTarget));
          }}
        >
          <input type="hidden" name="decision" value="approved" />
          <Input name="title" defaultValue={p.title} aria-label="عنوان النمط" />
          <Textarea name="description" rows={3} defaultValue={p.description} aria-label="وصف النمط" />
          <Input name="comment" defaultValue={p.teacher_comment ?? ""} placeholder="تعليق (اختياري)" aria-label="تعليق" />
          <div className="flex gap-2">
            <Button type="submit" disabled={pending}>
              {pending ? <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden /> : <Check className="h-5 w-5" aria-hidden />}
              حفظ واعتماد
            </Button>
            <Button variant="ghost" onClick={() => setMode("view")}>إلغاء</Button>
          </div>
        </form>
      ) : (
        <div>
          <h3 className="text-lg font-semibold leading-snug">{p.title}</h3>
          <p className="mt-1 leading-relaxed text-muted">{p.description}</p>
        </div>
      )}

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
        {p.confidence != null && <span>الثقة: <span className="font-medium text-text tabular-nums">{Math.round(p.confidence * 100)}%</span></span>}
        {p.first_seen && p.last_seen && <span>من {shortDate(p.first_seen)} إلى {shortDate(p.last_seen)}</span>}
        <span>الأدلة: {p.evidence.length}</span>
      </div>

      <details className="rounded-xl bg-bg p-3 text-sm" open={p.status === "pending"}>
        <summary className="cursor-pointer font-medium">الأدلة من السجل</summary>
        <ul className="mt-2 space-y-2">
          {shown.map((e) => (
            <li key={e.date} className="flex gap-2">
              <Link href={`/teacher/reports/${e.log_id}`} className="shrink-0 font-medium text-primary hover:underline">
                {shortDate(e.date)}
              </Link>
              <span className="flex gap-1 text-muted">
                <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                {e.quote}
              </span>
            </li>
          ))}
        </ul>
        {p.evidence.length > shown.length && <p className="mt-2 text-muted">و{p.evidence.length - shown.length} أدلة أخرى.</p>}
      </details>

      {p.teacher_comment && mode === "view" && <p className="text-sm text-muted">تعليقك: {p.teacher_comment}</p>}
      {error && <p role="alert" className="text-sm text-gentle-red-ink">{error}</p>}

      {mode === "reject" && (
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            submit(new FormData(e.currentTarget));
          }}
        >
          <input type="hidden" name="decision" value="rejected" />
          <Input name="comment" placeholder="سبب الرفض (اختياري)" aria-label="سبب الرفض" />
          <Button type="submit" variant="secondary" disabled={pending}>تأكيد الرفض</Button>
          <Button variant="ghost" onClick={() => setMode("view")}>إلغاء</Button>
        </form>
      )}

      {mode === "view" && p.status === "pending" && (
        <div className="flex flex-wrap gap-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit(new FormData(e.currentTarget));
            }}
          >
            <input type="hidden" name="decision" value="approved" />
            <Button type="submit" disabled={pending}>
              {pending ? <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden /> : <Check className="h-5 w-5" aria-hidden />}
              اعتماد
            </Button>
          </form>
          <Button variant="secondary" onClick={() => setMode("edit")}>
            <Pencil className="h-4 w-4" aria-hidden />
            تعديل
          </Button>
          <Button variant="ghost" onClick={() => setMode("reject")}>
            <X className="h-4 w-4" aria-hidden />
            رفض
          </Button>
        </div>
      )}
    </Card>
  );
}
