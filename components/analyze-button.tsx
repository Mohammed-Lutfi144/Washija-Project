"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Sparkles } from "lucide-react";
import type { AnalyzeState } from "@/app/actions/patterns";
import { Button } from "@/components/ui/button";
import { PATTERN_SCOPE } from "@/lib/constants";

/** زر «حلّل الآن»: يشغّل المستويات الثلاثة والقواعد ويعرض ملخصًا لكل مستوى. */
export function AnalyzeButton({ action }: { action: () => Promise<AnalyzeState> }) {
  const router = useRouter();
  const [state, setState] = useState<AnalyzeState>(null);
  const [pending, start] = useTransition();

  return (
    <div>
      <Button
        variant="soft"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setState(await action());
            router.refresh();
          })
        }
      >
        {pending ? <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden /> : <Sparkles className="h-5 w-5" aria-hidden />}
        {pending ? "جارٍ تحليل السجلات… (قد يستغرق دقيقة)" : "حلّل الآن"}
      </Button>
      {state?.error && <p role="alert" className="mt-2 text-sm text-gentle-red-ink">{state.error}</p>}
      {state?.results && (
        <ul role="status" className="mt-3 space-y-1 text-sm">
          {state.results.map((r) => (
            <li key={r.scope}>
              <span className="font-medium">{PATTERN_SCOPE[r.scope]}:</span>{" "}
              {r.status === "ok"
                ? `${r.created} نمط جديد، ${r.updated} تحديث${r.rejected ? `، و${r.rejected} مرفوض لنقص الأدلة` : ""} (من ${r.logs} سجلات)`
                : r.status === "skipped"
                  ? r.reason
                  : "تعذّر التحليل الآن، حاول لاحقًا."}
            </li>
          ))}
          {!!state.alerts && <li>{state.alerts} تنبيه جديد من القواعد الثابتة.</li>}
        </ul>
      )}
    </div>
  );
}
