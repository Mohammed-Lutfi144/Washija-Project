"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronLeft, GraduationCap, HeartHandshake, MessageCircle } from "lucide-react";
import { AuthShell, FormNotice } from "@/components/auth-shell";
import { Button, buttonClasses } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

/** رمز الدعوة: 32 بايت base64url (مثل TOKEN_RE في lib/invites، وهو ملف خادم فقط). */
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

/** يستخرج /i/<token> من رابط ملصوق (أي نص يحتويه، مثل رسالة واتساب كاملة). */
function inviteToken(text: string): string | null {
  const m = text.match(/\/i\/([A-Za-z0-9_-]{43})(?![A-Za-z0-9_-])/);
  if (!m || !TOKEN_RE.test(m[1])) return null;
  // من موقعنا فقط: الرابط بلا نطاق، أو نطاق هذا الموقع نفسه
  const url = text.match(/https?:\/\/[^\s/]+\/i\/[A-Za-z0-9_-]{43}/)?.[0];
  if (url) {
    try {
      if (new URL(url).host !== window.location.host) return null;
    } catch {
      return null;
    }
  }
  return m[1];
}

function Choice({ icon: Icon, title, text, ...props }: { icon: typeof HeartHandshake; title: string; text: string } & React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      className="flex w-full cursor-pointer items-center gap-4 rounded-2xl border border-border bg-surface p-4 text-start transition-colors hover:border-primary/40 hover:bg-primary-soft"
      {...props}
    >
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
        <Icon className="h-6 w-6" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-semibold">{title}</span>
        <span className="block text-sm text-muted">{text}</span>
      </span>
      <ChevronLeft className="h-5 w-5 shrink-0 text-muted" aria-hidden />
    </button>
  );
}

export function StartChooser() {
  const [screen, setScreen] = useState<"choose" | "parent">("choose");
  const [link, setLink] = useState("");
  const [error, setError] = useState(false);

  if (screen === "choose") {
    return (
      <AuthShell title="أهلًا بكم في وَشيجة" subtitle="تواصل تربوي بين المركز والبيت. من أنتم؟">
        <div className="space-y-3">
          <Choice icon={HeartHandshake} title="أنا ولي أمر" text="أتابع يوم طفلي وأنشطته" onClick={() => setScreen("parent")} />
          <Link href="/login" className="block">
            <span className="flex w-full items-center gap-4 rounded-2xl border border-border bg-surface p-4 transition-colors hover:border-primary/40 hover:bg-primary-soft">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
                <GraduationCap className="h-6 w-6" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-semibold">أنا معلّمة أو إدارة مدرسة</span>
                <span className="block text-sm text-muted">الدخول باسم المستخدم وكلمة المرور</span>
              </span>
              <ChevronLeft className="h-5 w-5 shrink-0 text-muted" aria-hidden />
            </span>
          </Link>
        </div>
      </AuthShell>
    );
  }

  const open = (e: React.FormEvent) => {
    e.preventDefault();
    const token = inviteToken(link.trim());
    if (!token) return setError(true);
    // داخل التطبيق نفسه: صفحة الدعوة تعرض زر الدخول (لا يُستهلك الرابط إلا بالضغط).
    // تحميل كامل عمدًا (لا router.push) لتطبَّق ترويسات /i/*: no-referrer و no-store.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/i/${token}`);
  };

  return (
    <AuthShell title="أهلًا بولي الأمر" subtitle="تدخلون إلى وَشيجة برابط خاص، دون اسم مستخدم أو كلمة مرور.">
      <div className="surface-tint flex items-start gap-3 rounded-xl bg-primary-soft p-4">
        <MessageCircle className="mt-0.5 h-6 w-6 shrink-0 text-primary" aria-hidden />
        <div className="leading-relaxed">
          <p className="font-semibold">افتحوا رابط الدعوة الذي أرسلته لكم المعلّمة عبر واتساب</p>
          <p className="mt-1 text-sm">اضغطوا الرابط في المحادثة وسيفتح هنا مباشرة. لم يصلكم رابط؟ اطلبوه من معلّمة طفلكم.</p>
        </div>
      </div>

      <form onSubmit={open} className="mt-6">
        <Label htmlFor="invite-link">
          أو الصقوا الرابط هنا <span className="font-normal text-muted">(اختياري)</span>
        </Label>
        {error && <FormNotice>هذا لا يبدو رابط دعوة من وَشيجة. انسخوا الرابط كاملًا من رسالة المعلّمة.</FormNotice>}
        <Input
          id="invite-link"
          type="text"
          inputMode="url"
          dir="ltr"
          autoComplete="off"
          placeholder="https://washijah.vercel.app/i/…"
          value={link}
          onChange={(e) => {
            setLink(e.target.value);
            setError(false);
          }}
          aria-invalid={error}
        />
        <Button type="submit" size="lg" className="mt-3 w-full" disabled={!link.trim()}>
          افتح الرابط
        </Button>
      </form>

      <button type="button" onClick={() => setScreen("choose")} className={buttonClasses({ variant: "ghost", className: "mt-4 w-full" })}>
        <ArrowRight className="h-4 w-4" aria-hidden />
        رجوع
      </button>
    </AuthShell>
  );
}
