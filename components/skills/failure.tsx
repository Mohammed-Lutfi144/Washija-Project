"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { dict, LANG_COOKIE, type Lang } from "@/lib/i18n";

const SLOW_MS = 12_000;

/** رسالة فشل مع زر إعادة. كل خطوة في الرحلة تنتهي بنتيجة أو بهذه الرسالة. */
export function Failure({ text, lang, onRetry, testId = "agent-error" }: { text: string; lang: Lang; onRetry?: () => void; testId?: string }) {
  return (
    <div role="alert" data-testid={testId} className="space-y-2 rounded-xl bg-gentle-red-soft p-3 text-gentle-red-ink">
      <p>{text}</p>
      {onRetry && <Button variant="secondary" className="h-auto min-h-11 py-2 text-sm" onClick={onRetry}><RotateCw className="h-4 w-4" aria-hidden />{dict(lang).retry}</Button>}
    </div>
  );
}

const reload = () => window.location.reload();

/** يُعرض ما دام الطلب معلّقًا، ولا يظهر إلا إن طال. الطلبات محمية من التكرار، فإعادة التحميل آمنة. */
export function SlowNotice({ lang, ms = SLOW_MS }: { lang: Lang; ms?: number }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), ms);
    return () => clearTimeout(timer);
  }, [ms]);
  return slow ? <Failure testId="slow-notice" text={dict(lang).messages.slow} lang={lang} onRetry={reload} /> : null;
}

/** بيانات لم تُحمَّل: رسالة وزر بدل بطاقة صامتة. */
export function LoadFailure({ lang }: { lang: Lang }) {
  return <Failure testId="load-error" text={dict(lang).loadError} lang={lang} onRetry={reload} />;
}

const subscribe = () => () => {};
const cookieLang = (): Lang => (new RegExp(`(^|; )${LANG_COOKIE}=en`).test(document.cookie) ? "en" : "ar");
export const useCookieLang = () => useSyncExternalStore(subscribe, cookieLang, () => "ar" as const);

/** error.tsx لصفحات الوكيل. اللغة من الكوكي لأن حدود الخطأ لا تقرأ الطلب. */
export function PageFailure({ error, retry }: { error: unknown; retry: () => void }) {
  const lang = useCookieLang();
  useEffect(() => { console.error("[agent] page failed", (error as { digest?: string } | null)?.digest ?? ""); }, [error]);
  return <Card className="mx-auto my-8 w-full max-w-md"><Failure testId="page-error" text={dict(lang).pageError} lang={lang} onRetry={retry} /></Card>;
}
