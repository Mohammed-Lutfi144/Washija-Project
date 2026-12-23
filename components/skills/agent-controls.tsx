"use client";

import { useState, useTransition } from "react";
import { LoaderCircle } from "lucide-react";
import {
  answerSkillQuestion, decideSkillPlan, finishTrial, reviseSkillPlan, runSkillAgent, simulateFollowUp, type AgentActionResult,
} from "@/app/actions/skill-agent";
import { Button, type ButtonVariant } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { ANSWERS } from "@/lib/agent/rules";

function useAction() {
  const [result, setResult] = useState<AgentActionResult | null>(null);
  const [pending, start] = useTransition();
  const run = (action: () => Promise<AgentActionResult>, done?: () => void) => {
    if (pending) return;
    setResult(null);
    start(async () => {
      try {
        const res = await action();
        setResult(res);
        if (res.ok) done?.();
      } catch {
        setResult({ ok: false, message: "تعذّر الاتصال. حاول مرة أخرى." });
      }
    });
  };
  const notice = result && !result.ok && (
    <p role="alert" data-testid="agent-error" className="rounded-xl bg-gentle-red-soft p-3 text-gentle-red-ink">{result.message}</p>
  );
  return { run, pending, result, notice };
}

function Act({ pending, onClick, variant, children }: { pending: boolean; onClick: () => void; variant?: ButtonVariant; children: React.ReactNode }) {
  return <Button variant={variant} disabled={pending} onClick={onClick}>{children}</Button>;
}

export function RunAgentButton({ skillId, label, demo }: { skillId: string; label: string; demo: boolean }) {
  const { run, pending, result, notice } = useAction();
  return (
    <div className="space-y-3">
      {notice}
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending} aria-busy={pending} onClick={() => run(() => runSkillAgent(skillId))}>
          {pending && <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden />}
          {pending ? "الوكيل يعمل…" : result?.offline ? "إعادة المحاولة" : label}
        </Button>
        {demo && result?.offline && (
          <Button variant="secondary" disabled={pending} onClick={() => run(() => runSkillAgent(skillId, true))}>تابع بمحاكاة معلّمة</Button>
        )}
      </div>
      {pending && <p role="status" className="text-sm text-muted">قد يستغرق ذلك دقيقة. يمكنك متابعة التسجيل بعد الانتهاء.</p>}
    </div>
  );
}

export function QuestionForm({ runId }: { runId: string }) {
  const { run, pending, notice } = useAction();
  return (
    <div className="space-y-3">
      {notice}
      <div className="grid gap-2 sm:grid-cols-2">
        {Object.entries(ANSWERS).map(([key, label]) => (
          <Act key={key} variant="secondary" pending={pending} onClick={() => run(() => answerSkillQuestion(runId, key))}>{label}</Act>
        ))}
      </div>
    </div>
  );
}

type PlanRef = { id: string; version: number };

export function TeacherPlanControls({ plan, status, hypothesis, action }: { plan: PlanRef; status: string; hypothesis: string; action: string }) {
  const { run, pending, notice } = useAction();
  const [editing, setEditing] = useState(false);
  const decide = (decision: "approve" | "reject" | "start") => run(() => decideSkillPlan({ planId: plan.id, version: plan.version, decision }));
  if (editing) {
    return (
      <form className="space-y-3" onSubmit={e => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        run(() => reviseSkillPlan({ planId: plan.id, version: plan.version, hypothesis: String(f.get("hypothesis")), action: String(f.get("action")) }), () => setEditing(false));
      }}>
        {notice}
        <label className="block text-sm font-medium">الفرضية<Textarea name="hypothesis" rows={3} maxLength={400} defaultValue={hypothesis} className="mt-1" /></label>
        <label className="block text-sm font-medium">الخطوة<Textarea name="action" rows={3} maxLength={400} defaultValue={action} className="mt-1" /></label>
        <p className="text-sm text-muted">يعيد الحفظ الخطة مسودة، ويلزم اعتمادها وقبول الأسرة من جديد.</p>
        <div className="flex gap-2">
          <Button type="submit" disabled={pending}>حفظ التعديل</Button>
          <Button variant="ghost" onClick={() => setEditing(false)}>إلغاء</Button>
        </div>
      </form>
    );
  }
  return (
    <div className="space-y-3">
      {notice}
      <div className="flex flex-wrap gap-2">
        {status === "draft" && <Act pending={pending} onClick={() => decide("approve")}>اعتماد وإرسال للأسرة</Act>}
        {status === "family_accepted" && <Act pending={pending} onClick={() => decide("start")}>ابدأ التجربة</Act>}
        <Act pending={pending} variant="secondary" onClick={() => setEditing(true)}>تعديل</Act>
        <Act pending={pending} variant="ghost" onClick={() => decide("reject")}>رفض الخطة</Act>
      </div>
    </div>
  );
}

export function FamilyPlanControls({ plan }: { plan: PlanRef }) {
  const { run, pending, notice } = useAction();
  const [mode, setMode] = useState<"revise" | "reject" | null>(null);
  const [note, setNote] = useState("");
  const decide = (decision: "accept" | "revise" | "reject") => run(() => decideSkillPlan({ planId: plan.id, version: plan.version, decision, note }));
  return (
    <div className="space-y-3">
      {notice}
      {mode ? (
        <>
          <label className="block text-sm font-medium">{mode === "revise" ? "ما الذي تودّون تعديله؟" : "السبب (اختياري)"}
            <Textarea name="decision-note" rows={2} maxLength={300} className="mt-1" value={note} onChange={e => setNote(e.target.value)} />
          </label>
          <div className="flex gap-2">
            <Act pending={pending} onClick={() => decide(mode)}>{mode === "revise" ? "إرسال الطلب" : "تأكيد الرفض"}</Act>
            <Act pending={pending} variant="ghost" onClick={() => setMode(null)}>إلغاء</Act>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Act pending={pending} onClick={() => decide("accept")}>نوافق على التجربة</Act>
          <Act pending={pending} variant="secondary" onClick={() => setMode("revise")}>نطلب تعديلًا</Act>
          <Act pending={pending} variant="ghost" onClick={() => setMode("reject")}>لا نوافق</Act>
        </div>
      )}
    </div>
  );
}

export function TrialControls({ skillId, demo, canFinish }: { skillId: string; demo: boolean; canFinish: boolean }) {
  const { run, pending, notice } = useAction();
  return (
    <div className="space-y-3">
      {notice}
      {canFinish && <Act pending={pending} onClick={() => run(() => finishTrial(skillId))}>اعرض نتيجة التجربة</Act>}
      {demo && (
        <div className="rounded-xl border border-dashed border-warning p-3">
          <p className="mb-2 text-sm text-warning-ink">وضع العرض · أسبوع متابعة اصطناعي</p>
          <div className="flex flex-wrap gap-2">
            <Act pending={pending} variant="secondary" onClick={() => run(() => simulateFollowUp(skillId, "improved"))}>محاكاة ارتفاع البيت</Act>
            <Act pending={pending} variant="secondary" onClick={() => run(() => simulateFollowUp(skillId, "dropped"))}>محاكاة انخفاض المدرسة</Act>
          </div>
        </div>
      )}
    </div>
  );
}
