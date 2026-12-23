"use client";

import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, RotateCcw } from "lucide-react";
import { restartDemo } from "@/app/actions/demo";
import { Failure, SlowNotice } from "@/components/skills/failure";
import { Button } from "@/components/ui/button";
import { dict, type Lang } from "@/lib/i18n";

/** يُحفظ حين يرى الزائر البداية بنفسه، فلا نقول له بعدها إنه وجد الرحلة في منتصفها. */
const SEEN = "washijah-demo-start";
const subscribe = () => () => {};
const sawStart = () => { try { return sessionStorage.getItem(SEEN) === "1"; } catch { return false; } };
const markStart = () => { try { sessionStorage.setItem(SEEN, "1"); } catch { /* تصفّح بلا تخزين */ } };

/** to: بداية الرحلة لهذا الحساب. في صفحة العرض العامة نبقى مكاننا. */
export function RestartDemo({ started, lang, to }: { started: boolean; lang: Lang; to?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const seen = useSyncExternalStore(subscribe, sawStart, () => true);
  const t = dict(lang).demo;
  useEffect(() => { if (!started) markStart(); }, [started]);
  const midway = started && !result?.ok && (!to || !seen);
  const run = () => start(async () => {
    try {
      const res = await restartDemo();
      setResult(res.ok ? { ok: true, text: t.restarted } : { ok: false, text: res.code === "wait" ? t.wait(res.seconds) : t.restartFailed });
      if (!res.ok) return;
      markStart();
      if (to) router.push(to);
      router.refresh();
    } catch {
      setResult({ ok: false, text: t.restartFailed });
    }
  });
  return (
    <div data-testid="restart-demo" className="space-y-2 rounded-xl border border-dashed border-warning p-3">
      {midway && <p role="status" data-testid="demo-midway" className="text-sm text-warning-ink">{t.midway}</p>}
      <Button variant="secondary" disabled={pending} aria-busy={pending} className="h-auto min-h-11 py-2 text-sm" onClick={run}>
        {pending ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <RotateCcw className="h-4 w-4" aria-hidden />}{pending ? t.restarting : t.restart}
      </Button>
      {pending && <SlowNotice lang={lang} />}
      {!pending && result && (result.ok ? <p role="status" data-testid="demo-restarted" className="text-sm text-success-ink">{result.text}</p> : <Failure testId="restart-error" text={result.text} lang={lang} onRetry={run} />)}
    </div>
  );
}
