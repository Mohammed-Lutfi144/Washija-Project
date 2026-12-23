"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, FastForward, LoaderCircle } from "lucide-react";
import {
  advanceDemoTime, answerSkillQuestion, decideSkillPlan, retrySkillAgent, reviseSkillPlan, runDemoScan, runSkillAgent, type AgentActionResult,
} from "@/app/actions/skill-agent";
import { Failure, SlowNotice } from "@/components/skills/failure";
import { Button, type ButtonVariant } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { ANSWER_KEYS } from "@/lib/agent/rules";
import { dict, type Lang } from "@/lib/i18n";

function useAction(lang: Lang) {
  const [problem, setProblem] = useState<{ text: string; retry?: () => void } | null>(null);
  const [pending, start] = useTransition();
  const t = dict(lang).messages;
  const run = (action: () => Promise<AgentActionResult>, done?: () => void) => {
    if (pending) return;
    setProblem(null);
    start(async () => {
      try {
        const res = await action();
        if (res.ok) done?.();
        else setProblem({ text: t[res.code], retry: res.code === "off" || res.code === "invalid" || res.code === "stale" ? undefined : () => run(action, done) });
      } catch {
        setProblem({ text: t.network, retry: () => run(action, done) });
      }
    });
  };
  const notice = pending ? <SlowNotice lang={lang} /> : problem && <Failure text={problem.text} lang={lang} onRetry={problem.retry} />;
  return { run, pending, notice };
}

function Act({ pending, onClick, variant, children }: { pending: boolean; onClick: () => void; variant?: ButtonVariant; children: React.ReactNode }) {
  return <Button variant={variant} disabled={pending} onClick={onClick} className="h-auto min-h-12 py-2">{children}</Button>;
}

/** يحدّث قائمة اليوم ما دامت الصفحة ظاهرة. */
export function KeepFresh({ seconds = 6 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, seconds * 1_000);
    return () => clearInterval(timer);
  }, [router, seconds]);
  return null;
}

export function RunAgentButton({ skillId, lang, reviewed = false }: { skillId: string; lang: Lang; reviewed?: boolean }) {
  const { run, pending, notice } = useAction(lang);
  const t = dict(lang).teacher;
  return (
    <div className="space-y-3">
      {notice}
      <Button variant="secondary" disabled={pending} aria-busy={pending} onClick={() => run(() => runSkillAgent(skillId))}>
        {pending && <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden />}
        {pending ? t.working : reviewed ? t.reviewed : t.analyze}
      </Button>
    </div>
  );
}

/** تشغيل توقف في منتصفه: رسالة، وزر يعيد الحدث نفسه. */
export function StoppedRun({ skillId, lang }: { skillId: string; lang: Lang }) {
  const { run, pending, notice } = useAction(lang);
  const t = dict(lang);
  if (notice || pending) return notice || <p role="status" className="text-muted">{t.teacher.working}</p>;
  return <Failure testId="run-stopped" text={t.teacher.stopped} lang={lang} onRetry={() => run(() => retrySkillAgent(skillId))} />;
}

export function QuestionForm({ skillId, runId, lang }: { skillId: string; runId: string; lang: Lang }) {
  const { run, pending, notice } = useAction(lang);
  const [note, setNote] = useState("");
  const t = dict(lang);
  return (
    <div className="space-y-3">
      <label className="block text-sm font-medium">{t.family.note} ({t.optional})
        <Textarea name="answer-note" rows={2} maxLength={200} className="mt-1" value={note} onChange={e => setNote(e.target.value)} />
        <span className="mt-1 block font-normal text-muted">{t.family.noteHint}</span>
      </label>
      {notice}
      <div className="grid gap-2 sm:grid-cols-2">
        {ANSWER_KEYS.map(answer => (
          <Act key={answer} variant="secondary" pending={pending} onClick={() => run(() => answerSkillQuestion({ skillId, runId, answer, note }))}>{t.answers[answer]}</Act>
        ))}
      </div>
    </div>
  );
}

type PlanRef = { id: string; version: number };

export function TeacherPlanControls({ skillId, plan, status, hypothesis, action, lang }: { skillId: string; plan: PlanRef; status: string; hypothesis: string; action: string; lang: Lang }) {
  const { run, pending, notice } = useAction(lang);
  const [mode, setMode] = useState<"edit" | "reject" | null>(null);
  const [note, setNote] = useState("");
  const t = dict(lang), p = t.plan;
  const decide = (decision: "approve" | "reject" | "start") => run(() => decideSkillPlan({ skillId, planId: plan.id, version: plan.version, decision, note }), () => setMode(null));
  const reason = (
    <label className="block text-sm font-medium">{p.reason} ({t.optional})
      <Textarea name="decision-note" rows={2} maxLength={300} className="mt-1" value={note} onChange={e => setNote(e.target.value)} />
    </label>
  );
  const active = status === "active";
  if (mode === "edit") {
    return (
      <form className="space-y-3" onSubmit={e => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        run(() => reviseSkillPlan({ planId: plan.id, version: plan.version, hypothesis: String(f.get("hypothesis")), action: String(f.get("action")), note }), () => setMode(null));
      }}>
        <label className="block text-sm font-medium">{p.step}<Textarea name="action" rows={3} minLength={10} maxLength={400} defaultValue={action} className="mt-1" /></label>
        <label className="block text-sm font-medium">{p.hypothesis}<Textarea name="hypothesis" rows={3} minLength={10} maxLength={400} defaultValue={hypothesis} className="mt-1" /></label>
        {reason}
        <p className="text-sm text-muted">{p.editHint}</p>
        {notice}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending}>{p.save}</Button>
          <Button variant="ghost" onClick={() => setMode(null)}>{t.cancel}</Button>
        </div>
      </form>
    );
  }
  if (mode === "reject") {
    return (
      <div className="space-y-3">
        {reason}
        <p className="text-sm text-muted">{p.rejectHint}</p>
        {notice}
        <div className="flex flex-wrap gap-2">
          <Act pending={pending} onClick={() => decide("reject")}>{active ? p.confirmStop : p.confirmReject}</Act>
          <Act pending={pending} variant="ghost" onClick={() => setMode(null)}>{t.cancel}</Act>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {notice}
      <div className="flex flex-wrap gap-2">
        {status === "draft" && <Act pending={pending} onClick={() => decide("approve")}>{p.approve}</Act>}
        {status === "family_accepted" && <Act pending={pending} onClick={() => decide("start")}>{p.start}</Act>}
        {!active && <Act pending={pending} variant="secondary" onClick={() => setMode("edit")}>{p.edit}</Act>}
        <Act pending={pending} variant="ghost" onClick={() => setMode("reject")}>{active ? p.stop : p.reject}</Act>
      </div>
    </div>
  );
}

export function FamilyPlanControls({ skillId, plan, lang, active = false }: { skillId: string; plan: PlanRef; lang: Lang; active?: boolean }) {
  const { run, pending, notice } = useAction(lang);
  const [mode, setMode] = useState<"revise" | "reject" | null>(null);
  const [note, setNote] = useState("");
  const t = dict(lang), f = t.family;
  const decide = (decision: "accept" | "revise" | "reject") => run(() => decideSkillPlan({ skillId, planId: plan.id, version: plan.version, decision, note }), () => setMode(null));
  if (mode) {
    return (
      <div className="space-y-3">
        <label className="block text-sm font-medium">{mode === "revise" ? f.reviseLabel : `${t.plan.reason} (${t.optional})`}
          <Textarea name="decision-note" rows={2} maxLength={300} className="mt-1" value={note} onChange={e => setNote(e.target.value)} />
        </label>
        {notice}
        <div className="flex flex-wrap gap-2">
          <Act pending={pending} onClick={() => decide(mode)}>{mode === "revise" ? f.send : active ? t.plan.confirmStop : f.confirmReject}</Act>
          <Act pending={pending} variant="ghost" onClick={() => setMode(null)}>{t.cancel}</Act>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {notice}
      <div className="flex flex-wrap gap-2">
        {active ? <Act pending={pending} variant="ghost" onClick={() => setMode("reject")}>{t.plan.stop}</Act> : (
          <>
            <Act pending={pending} onClick={() => decide("accept")}>{f.accept}</Act>
            <Act pending={pending} variant="secondary" onClick={() => setMode("revise")}>{f.revise}</Act>
            <Act pending={pending} variant="ghost" onClick={() => setMode("reject")}>{f.reject}</Act>
          </>
        )}
      </div>
    </div>
  );
}

/** تقديم الزمن: يظهر لمدرسة العرض وحدها، والخادم يرفضه لغيرها. */
export function DemoAdvance({ skillId, lang, kind }: { skillId: string; lang: Lang; kind: "trial" | "silence" }) {
  const { run, pending, notice } = useAction(lang);
  const t = dict(lang).teacher;
  return (
    <div className="space-y-3 rounded-xl border border-dashed border-warning p-3">
      <p className="flex items-center gap-2 text-sm text-warning-ink"><FastForward className="h-4 w-4 rtl:rotate-180" aria-hidden />{t.advance}</p>
      {notice}
      <div className="flex flex-wrap gap-2">
        {(kind === "silence" ? ["silence"] as const : ["improved", "dropped"] as const).map(what => (
          <Act key={what} pending={pending} variant="secondary" onClick={() => run(() => advanceDemoTime(skillId, what))}>{t[what]}</Act>
        ))}
      </div>
    </div>
  );
}

/** يشغّل الفحص اليومي نفسه أمام الجمهور، محصورًا في طلاب المعلمة. لمدرسة العرض وحدها. */
export function DemoScan({ lang }: { lang: Lang }) {
  const [pending, start] = useTransition();
  const [text, setText] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const t = dict(lang);
  const scan = () => start(async () => {
    setFailed(null);
    setText(null);
    try {
      const res = await runDemoScan();
      if (res.ok) setText(t.teacher.scanned(res.checked, res.ran));
      else setFailed(t.messages[res.code === "failed" ? "scanFailed" : res.code]);
    } catch {
      setFailed(t.messages.network);
    }
  });
  return (
    <div className="space-y-2 rounded-xl border border-dashed border-warning p-3">
      <p className="text-sm text-warning-ink">{t.teacher.demo} · {t.teacher.scanHint}</p>
      <Button variant="secondary" disabled={pending} aria-busy={pending} className="h-auto min-h-12 py-2" onClick={scan}>
        {pending ? <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden /> : <CalendarClock className="h-5 w-5" aria-hidden />}{t.teacher.scan}
      </Button>
      {pending ? <SlowNotice lang={lang} ms={25_000} /> : failed && <Failure testId="scan-error" text={failed} lang={lang} onRetry={scan} />}
      {text && <p role="status" data-testid="scan-result" className="text-sm">{text}</p>}
    </div>
  );
}
