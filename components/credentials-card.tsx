"use client";

import { useState } from "react";
import { Check, Copy, KeyRound, MessageCircle, TriangleAlert } from "lucide-react";
import type { Credentials } from "@/app/actions/admin";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

function Row({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-xl bg-bg px-3 py-2">
      <span className="w-28 shrink-0 text-sm text-muted">{label}</span>
      <span dir="ltr" className="min-w-0 flex-1 truncate font-mono text-base font-semibold" data-credential={label}>
        {value}
      </span>
      <button
        type="button"
        aria-label={`نسخ ${label}`}
        className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-surface hover:text-text"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          } catch {
            // المتصفح منع النسخ
          }
        }}
      >
        {copied ? <Check className="h-4 w-4 text-success" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
      </button>
    </div>
  );
}

/**
 * شاشة بيانات الدخول (تظهر مرة واحدة): الرابط واسم المستخدم وكلمة المرور، مع نسخ ومشاركة واتساب.
 * كلمة المرور في ذاكرة الصفحة فقط؛ لا تُحفظ في أي تخزين، وتختفي بمغادرة الصفحة.
 */
export function CredentialsCard({ c, title }: { c: Credentials; title: string }) {
  const [copiedAll, setCopiedAll] = useState(false);
  const message =
    `السلام عليكم ${c.fullName}،\n` +
    `أُنشئ حسابك في وَشيجة ${c.purpose ?? `لإدارة ${c.schoolName}`}.\n` +
    `رابط الدخول: ${c.loginUrl}\n` +
    `اسم المستخدم: ${c.username}\n` +
    `كلمة المرور المؤقتة: ${c.password}\n` +
    `ستُطلب منك كلمة مرور جديدة عند أول دخول.`;

  return (
    <Card tone="primary" className="space-y-4">
      <div className="flex items-center gap-2">
        <KeyRound className="h-5 w-5 text-primary" aria-hidden />
        <h2 className="text-lg font-semibold">{title}</h2>
      </div>
      <p role="alert" className="flex items-start gap-2 rounded-xl bg-warning-soft p-3 text-sm text-warning-ink">
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        كلمة المرور تظهر هذه المرة فقط ولا تُحفظ في أي مكان. انسخها أو شاركها الآن.
      </p>
      <div className="space-y-2">
        <Row label="رابط الدخول" value={c.loginUrl} />
        <Row label="اسم المستخدم" value={c.username} />
        <Row label="كلمة المرور" value={c.password} />
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-5 font-medium text-white transition-colors hover:bg-primary-hover"
        >
          <MessageCircle className="h-5 w-5" aria-hidden />
          شارك عبر واتساب
        </a>
        <Button
          variant="secondary"
          className="flex-1"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(message);
              setCopiedAll(true);
              setTimeout(() => setCopiedAll(false), 1500);
            } catch {
              // المتصفح منع النسخ
            }
          }}
        >
          {copiedAll ? <Check className="h-5 w-5" aria-hidden /> : <Copy className="h-5 w-5" aria-hidden />}
          {copiedAll ? "نُسخت الرسالة" : "نسخ رسالة جاهزة"}
        </Button>
      </div>
    </Card>
  );
}
