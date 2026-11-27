"use client";

import { useState } from "react";
import { Check, Copy, KeyRound, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

/** رمز الدعوة لربط ولي الأمر: نسخ الرمز، ونسخ/مشاركة رسالة جاهزة. */
export function InviteCodeCard({ code, studentName, highlight = false }: { code: string; studentName: string; highlight?: boolean }) {
  const [copied, setCopied] = useState<"code" | "message" | null>(null);
  // تُبنى عند الضغط فقط (window غير متاح أثناء العرض على الخادم)
  const buildMessage = () =>
    `السلام عليكم، يسعدنا متابعة يوم ${studentName} معكم عبر منصة وَشيجة.\n` +
    `1) أنشئ حسابًا كولي أمر من الرابط: ${window.location.origin}/signup\n` +
    `2) أدخل رمز الدعوة: ${code}`;

  async function copy(text: string, which: "code" | "message") {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(which);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // المتصفح منع النسخ؛ يبقى الرمز ظاهرًا للنسخ اليدوي
    }
  }

  async function share() {
    const message = buildMessage();
    if (navigator.share) {
      try {
        await navigator.share({ text: message });
        return;
      } catch {
        // أُلغيت المشاركة
      }
    }
    copy(message, "message");
  }

  return (
    <Card tone={highlight ? "accent" : "default"}>
      <div className="flex items-center gap-2 text-sm font-medium text-muted">
        <KeyRound className="h-4 w-4" aria-hidden />
        رمز دعوة ولي الأمر
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <span dir="ltr" className="rounded-xl bg-bg px-4 py-2 font-mono text-3xl font-bold tracking-[0.3em]" aria-label={`الرمز ${code.split("").join(" ")}`}>
          {code}
        </span>
        <Button variant="secondary" onClick={() => copy(code, "code")} aria-live="polite">
          {copied === "code" ? <Check className="h-5 w-5 text-success" aria-hidden /> : <Copy className="h-5 w-5" aria-hidden />}
          {copied === "code" ? "نُسخ" : "نسخ الرمز"}
        </Button>
      </div>
      <p className="mt-3 text-sm text-muted">أرسل الرمز لولي الأمر ليربط حسابه بـ{studentName} من صفحة «اربط حسابك».</p>
      <Button variant="soft" className="mt-3 w-full sm:w-auto" onClick={share}>
        {copied === "message" ? <Check className="h-5 w-5" aria-hidden /> : <Share2 className="h-5 w-5" aria-hidden />}
        {copied === "message" ? "نُسخت الرسالة" : "مشاركة رسالة جاهزة"}
      </Button>
    </Card>
  );
}
