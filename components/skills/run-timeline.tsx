"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen, Calculator, CircleHelp, Database, GitCompareArrows, History, LoaderCircle, MessageSquareText, ShieldCheck, Sparkles, type LucideIcon,
} from "lucide-react";
import { Failure } from "@/components/skills/failure";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import type { StepTool } from "@/lib/agent/core";
import type { RunRow, RunStatus } from "@/lib/agent/service";
import { dict, formatTime, type Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type SlimRun = Pick<RunRow, "id" | "trigger" | "due" | "status" | "source" | "steps" | "metrics" | "created_at">;
const ICON: Record<StepTool, LucideIcon> = {
  read_totals: Database, load_memory: History, calculate_gap: Calculator, scan_note: MessageSquareText, search_knowledge: BookOpen,
  ask_model: Sparkles, check_output: ShieldCheck, compare_trial: GitCompareArrows, decide: CircleHelp,
};
export const RUN_TONE: Record<RunStatus, BadgeTone> = {
  running: "sky", question: "lavender", answered: "lavender", drafted: "primary", no_action: "neutral", handed: "warning", reviewed: "success", closed: "neutral", failed: "gentle",
};

export function RunTimeline({ run, lang, animated = false }: { run: SlimRun; lang: Lang; animated?: boolean }) {
  const t = dict(lang).run;
  const running = run.status === "running";
  return (
    <div data-testid="run-timeline" data-status={run.status} data-source={run.source ?? ""}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="me-auto"><span className="text-muted">{t.trigger}: </span><b className="font-semibold">{t.triggers[run.trigger]}{run.due && ` · ${t.triggers[run.due]}`}</b> <span className="text-muted">· {formatTime(run.created_at, lang)}</span></span>
        <Badge tone={RUN_TONE[run.status]}>{t.statuses[run.status]}</Badge>
        {run.source && <Badge tone={run.source === "gemini" ? "lavender" : run.source === "rules" ? "neutral" : "warning"}>{t.sources[run.source]}</Badge>}
      </div>
      <ol className="mt-4" aria-live={running ? "polite" : undefined}>
        {run.steps.map((s, i) => {
          const Icon = ICON[s.tool], { input, result } = t.stepText(s.tool, s.data), decision = s.tool === "decide";
          return (
            <li key={i} data-testid="run-step" className={cn("relative flex gap-3 pb-4 last:pb-0", animated && "step-in")} style={animated ? { animationDelay: `${i * 160}ms` } : undefined}>
              {(i < run.steps.length - 1 || running) && <span aria-hidden className="absolute start-[17px] top-9 bottom-0 w-px bg-border" />}
              <span className={cn("inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full", !s.ok ? "bg-warning-soft text-warning-ink" : decision ? "bg-primary text-white" : "bg-primary-soft text-primary-ink")}>
                <Icon className="h-4 w-4" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-baseline justify-between gap-2 text-sm"><span className="font-semibold">{t.tools[s.tool]}</span>{s.ms > 0 && <span className="shrink-0 text-xs tabular-nums text-muted" dir="auto">{t.ms(s.ms)}</span>}</p>
                {!decision && <p className="text-sm text-muted">{input}</p>}
                <p className={cn("text-sm", decision && "font-semibold text-primary-ink")}>{result}</p>
              </div>
            </li>
          );
        })}
        {running && <li role="status" className="flex items-center gap-3 text-sm text-muted"><span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-sky-soft text-sky-ink"><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /></span>{t.live}</li>}
      </ol>
      {run.metrics && <p className="mt-3 text-xs text-muted">{t.total(run.metrics.total_ms, run.metrics.model_calls)}</p>}
    </div>
  );
}

/** إخفاقات متتالية قبل أن نخبر المستخدم أن التحديث توقف. */
const MAX_MISSES = 4;

/** نبض الصفحة المفتوحة: يعرض الخطوات أثناء التنفيذ، ويحدّث الصفحة عند تغيّر الحالة. الأسرة لا تصلها خطوات. */
export function AgentPulse({ skillId, v, run, lang }: { skillId: string; v: string; run: SlimRun | null; lang: Lang }) {
  const router = useRouter();
  const [first] = useState({ id: run?.id, live: run?.status === "running" });
  const [seen, setSeen] = useState<SlimRun | null>(null);
  const [offline, setOffline] = useState(false);
  const busy = run?.status === "running";
  useEffect(() => {
    let stopped = false, live = busy, misses = 0, timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (document.visibilityState === "visible") {
        try {
          const res = await fetch(`/api/agent/pulse?skill=${skillId}`, { cache: "no-store" });
          if (stopped) return;
          // 429 يعني أن الخادم يعمل، والمحاولة التالية تكفي. انتهاء الجلسة لا تصلحه إعادة النبض
          misses = res.ok || res.status === 429 ? 0 : res.status === 401 ? MAX_MISSES : misses + 1;
          if (res.ok) {
            const pulse = (await res.json()) as { v: string; run: SlimRun | null };
            if (stopped) return;
            live = pulse.run?.status === "running";
            setSeen(pulse.run);
            if (pulse.v !== v && !live) router.refresh();
          }
        } catch {
          misses++;
        }
        if (stopped) return;
        setOffline(misses >= MAX_MISSES);
      }
      if (!stopped) timer = setTimeout(tick, live ? 600 : 3_000);
    };
    timer = setTimeout(tick, live ? 250 : 2_000);
    return () => { stopped = true; clearTimeout(timer); };
  }, [skillId, v, busy, router]);
  const current = seen && (!run || seen.created_at > run.created_at || (seen.id === run.id && seen.steps.length >= run.steps.length)) ? seen : run;
  const notice = offline && <Failure testId="pulse-offline" text={dict(lang).messages.offline} lang={lang} onRetry={() => window.location.reload()} />;
  return <>{notice}{current && <RunTimeline run={current} lang={lang} animated={first.live || current.id !== first.id} />}</>;
}
