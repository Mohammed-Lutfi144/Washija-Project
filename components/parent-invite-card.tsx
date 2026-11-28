"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { Check, Copy, LoaderCircle, MessageCircle, RefreshCw, Share2, TriangleAlert } from "lucide-react";
import type { IssueState } from "@/app/actions/invites";
import type { ParentLink } from "@/app/actions/students";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { formatArabicDate, todayISO } from "@/lib/dates";

/** رقم واتساب بالصيغة الدولية دون «+» (يُكتب ولا يُحفظ). 05XXXXXXXX ← 9665XXXXXXXX. */
function waNumber(raw: string): string {
  const d = raw.replace(/\D/g, "").replace(/^00/, "");
  if (/^05\d{8}$/.test(d)) return `966${d.slice(1)}`;
  return d;
}

export function inviteMessage(l: ParentLink): string {
  return l.kind === "relogin"
    ? `السلام عليكم ${l.guardianName}، هذا رابط دخول جديد إلى وَشيجة لمتابعة ${l.childName}. اضغط الرابط للدخول مباشرة: ${l.url}`
    : `السلام عليكم ${l.guardianName}، أهلاً بك في وَشيجة لمتابعة ${l.childName} مع المعلم. اضغط الرابط للدخول مباشرة: ${l.url}`;
}

/**
 * شاشة «دعوة ولي الأمر» (PLAN-ACCOUNTS 6): الرابط يظهر هنا فقط ولا يُخزَّن في المتصفح.
 * مشاركة واتساب (رقم اختياري لا يُحفظ)، أو مشاركة النظام على الجوال، أو نسخ الرابط، أو رابط جديد يُبطل القديم.
 */
export function ParentInviteCard({ link: initial, regenerate }: { link: ParentLink; regenerate?: () => Promise<IssueState> }) {
  const [link, setLink] = useState(initial);
  const [phone, setPhone] = useState("");
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [renewed, setRenewed] = useState(false);
  // Web Share API متاحة على الجوال غالبًا (false على الخادم، والقيمة الحقيقية في المتصفح)
  const canShare = useSyncExternalStore(
    () => () => {},
    () => typeof navigator.share === "function",
    () => false,
  );

  const msg = inviteMessage(link);
  const num = waNumber(phone);
  const waHref = `https://wa.me/${num.length >= 8 ? num : ""}?text=${encodeURIComponent(msg)}`;

  return (
    <Card tone="primary" className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">{link.kind === "relogin" ? "رابط دخول جديد لولي الأمر" : "دعوة ولي الأمر"}</h2>
        <p className="text-sm text-muted">
          لـ{link.guardianName || "ولي الأمر"} لمتابعة {link.childName}. يعمل مرة واحدة حتى {formatArabicDate(todayISO(new Date(link.expiresAt)), { weekday: "long", day: "numeric", month: "long" })}.
        </p>
      </div>
      <p role="note" className="flex items-start gap-2 rounded-xl bg-warning-soft p-3 text-sm text-warning-ink">
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        لن يظهر هذا الرابط مرة أخرى بعد مغادرة الشاشة. شاركه الآن، أو أنشئ رابطًا جديدًا لاحقًا.
      </p>
      {renewed && <p role="status" className="text-sm text-success-ink">أُنشئ رابط جديد وأُبطل الرابط السابق.</p>}

      <Field label="رقم واتساب ولي الأمر (اختياري، لا يُحفظ)" htmlFor="wa-phone" hint="اتركه فارغًا لتختار جهة الاتصال من واتساب">
        <Input id="wa-phone" type="tel" inputMode="tel" dir="ltr" className="text-start" placeholder="05XXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="off" />
      </Field>

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          data-invite-wa
          className="inline-flex h-14 flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-lg font-semibold text-white transition-colors hover:bg-primary-hover"
        >
          <MessageCircle className="h-6 w-6" aria-hidden />
          شارك عبر واتساب
        </a>
        {canShare && (
          <Button variant="secondary" size="lg" onClick={() => navigator.share({ text: msg }).catch(() => {})}>
            <Share2 className="h-5 w-5" aria-hidden />
            مشاركة
          </Button>
        )}
      </div>

      <div className="flex items-center gap-2 rounded-xl bg-surface px-3 py-2">
        <span dir="ltr" className="min-w-0 flex-1 truncate font-mono text-sm" data-invite-url>
          {link.url}
        </span>
        <Button
          variant="ghost"
          aria-label="نسخ الرابط"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(link.url);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            } catch {
              // المتصفح منع النسخ
            }
          }}
        >
          {copied ? <Check className="h-4 w-4 text-success" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
          {copied ? "نُسخ" : "نسخ الرابط"}
        </Button>
      </div>

      {regenerate && (
        <Button
          variant="ghost"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await regenerate();
              if (r?.ok) {
                setLink(r.link);
                setRenewed(true);
                setError(null);
              } else setError(r?.error ?? "تعذّر إنشاء رابط جديد.");
            })
          }
        >
          {pending ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <RefreshCw className="h-4 w-4" aria-hidden />}
          إنشاء رابط جديد (يُبطل هذا الرابط)
        </Button>
      )}
      {error && <p role="alert" className="text-sm text-gentle-red-ink">{error}</p>}
    </Card>
  );
}
