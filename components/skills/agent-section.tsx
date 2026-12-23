import { DemoAdvance, DemoScan, FamilyPlanControls, QuestionForm, RunAgentButton, StoppedRun, TeacherPlanControls } from "@/components/skills/agent-controls";
import { gapText, OutcomeCard } from "@/components/skills/gap-card";
import { AgentPulse, RunTimeline, type SlimRun } from "@/components/skills/run-timeline";
import { Badge } from "@/components/ui/badge";
import { Card, CardTitle } from "@/components/ui/card";
import { versionOf, type FamilyQuestion } from "@/lib/agent/pulse";
import { type PlanRow, type RunRow, type SkillState } from "@/lib/agent/service";
import type { HandReason } from "@/lib/agent/core";
import type { Answer } from "@/lib/agent/rules";
import { dict, formatDay, referenceIn, type Dict, type Lang } from "@/lib/i18n";

export const slimRun = ({ id, trigger, due, status, source, steps, metrics, created_at }: RunRow): SlimRun => ({ id, trigger, due, status, source, steps, metrics, created_at });

export function PlanBody({ plan, lang }: { plan: PlanRow; lang: Lang }) {
  const t = dict(lang);
  return (
    <dl className="space-y-3">
      <div><dt className="text-sm text-muted">{t.plan.change} · {t.env[plan.environment]}</dt><dd className="font-semibold" data-testid="plan-change">{t.changes[plan.change]}</dd></div>
      <div><dt className="text-sm text-muted">{t.plan.step}</dt><dd dir="auto">{plan.action[lang]}</dd></div>
      <div><dt className="text-sm text-muted">{t.plan.hypothesis}</dt><dd dir="auto">{plan.hypothesis[lang]}</dd></div>
      <div><dt className="text-sm text-muted">{t.plan.review}</dt><dd>{plan.review_date ? formatDay(plan.review_date, lang) : t.plan.reviewAfter(plan.review_days)}</dd></div>
    </dl>
  );
}

/** ما بنى عليه الوكيل اقتراحه: القياس، وسؤال الأسرة وإجابتها. */
export function Evidence({ run, t, lang }: { run: RunRow; t: Dict; lang: Lang }) {
  const e = run.evidence;
  return (
    <div className="space-y-1 rounded-xl bg-bg p-3 text-sm">
      {e && <p><span className="text-muted">{t.plan.evidence}: </span>{t.env.school} {t.gap.of(e.totals.school.independent, e.totals.school.opportunities)} · {t.env.home} {t.gap.of(e.totals.home.independent, e.totals.home.opportunities)}. {gapText(e, t)}</p>}
      {run.question && <p><span className="text-muted">{t.plan.question}: </span>{run.question[lang]}</p>}
      {run.question && run.status !== "question" && <p><span className="text-muted">{t.plan.answer}: </span>{run.answer ? t.answers[run.answer] : t.plan.noReply}</p>}
      {run.answer_note && <p><span className="text-muted">{t.plan.familyNote}: </span><span dir="auto">{run.answer_note}</span></p>}
    </div>
  );
}

export function PlanReview({ plan, run, skillId, lang }: { plan: PlanRow; run: RunRow | undefined; skillId: string; lang: Lang }) {
  const t = dict(lang);
  return (
    <div className="space-y-4">
      {run && <Evidence run={run} t={t} lang={lang} />}
      <PlanBody plan={plan} lang={lang} />
      {plan.knowledge.length > 0 && (
        <div className="text-sm text-muted">
          <p>{t.plan.references}:</p>
          {/* العنوان الرئيسي للمرجع دون قائمة أقسامه */}
          <ul className="mt-1 space-y-1">{[...new Set(plan.knowledge.map(k => k.title.split(" — ")[0]))].map(title => <li key={title} dir="auto">{referenceIn(title, lang)}</li>)}</ul>
        </div>
      )}
      {plan.status === "revision_requested" && <p className="rounded-xl bg-warning-soft p-3 text-warning-ink">{t.plan.requested(plan.decision_note)}</p>}
      {plan.status === "teacher_approved" && <p className="text-muted">{t.plan.waitingFamily}</p>}
      <TeacherPlanControls key={`${plan.id}:${plan.version}:${plan.status}`} skillId={skillId} plan={{ id: plan.id, version: plan.version }} status={plan.status} hypothesis={plan.hypothesis[lang]} action={plan.action[lang]} lang={lang} />
    </div>
  );
}

/** لوحة المعلمة: القرار الحالي، والموافقة، وخطوات الوكيل مباشرة. */
export function TeacherAgent({ skillId, state, lang, demo }: { skillId: string; state: SkillState; lang: Lang; demo: boolean }) {
  const { plan, completed, runs, due } = state;
  const t = dict(lang);
  const latest = runs[0] ?? null;
  const question = plan ? undefined : runs.find(r => r.status === "question");
  const handed = latest?.status === "handed" && (!plan || latest.reason === "trial_ended") ? latest : null;
  const running = latest?.status === "running";
  return (
    <>
      {completed?.outcome && !plan && <OutcomeCard outcome={completed.outcome} lang={lang} />}
      <Card className="space-y-4" data-testid="teacher-agent">
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="me-auto">{t.teacher.agent}</CardTitle>
          {plan && <Badge tone={plan.status === "active" ? "success" : "primary"}>{t.status[plan.status]}</Badge>}
        </div>
        {due && !running && <p role="status" className="rounded-xl bg-sky-soft p-3 text-sm text-sky-ink">{t.teacher.dueNote(t.teacher.due[due.trigger])}</p>}
        {latest?.status === "failed" && <StoppedRun key={latest.id + latest.created_at} skillId={skillId} lang={lang} />}
        {plan && handed && <p className="rounded-xl bg-warning-soft p-3 text-warning-ink"><b>{t.teacher.attention}: </b>{t.teacher.handed.trial_ended}</p>}
        {plan ? (
          <>
            <PlanReview plan={plan} run={runs.find(r => r.id === plan.run_id)} skillId={skillId} lang={lang} />
            {plan.status === "active" && demo && !due && <DemoAdvance skillId={skillId} lang={lang} kind="trial" />}
          </>
        ) : handed ? (
          <>
            <div className="rounded-xl bg-warning-soft p-3 text-warning-ink"><p className="font-semibold">{t.teacher.attention}</p><p>{t.teacher.handed[handed.reason as HandReason]}</p></div>
            <Evidence run={handed} t={t} lang={lang} />
            <RunAgentButton skillId={skillId} lang={lang} reviewed={handed.reason === "concern"} />
          </>
        ) : question ? (
          <><Evidence run={question} t={t} lang={lang} /><p className="text-muted">{t.teacher.waiting}</p>{demo && !due && <DemoAdvance skillId={skillId} lang={lang} kind="silence" />}</>
        ) : !running && latest?.status !== "failed" && (
          <><p className="text-muted">{t.teacher.idle}</p><RunAgentButton skillId={skillId} lang={lang} /></>
        )}
        {demo && <DemoScan lang={lang} />}
      </Card>
      <Card id="agent-run" className="scroll-mt-20 space-y-4" data-testid="agent-run">
        <CardTitle>{t.run.title}</CardTitle>
        {!latest && <p className="text-muted">{t.run.empty}</p>}
        <AgentPulse skillId={skillId} v={versionOf(latest, state.latestPlan)} run={latest && slimRun(latest)} lang={lang} />
        {runs.length > 1 && (
          <details className="border-t border-border pt-3">
            <summary className="min-h-11 cursor-pointer content-center text-sm text-muted">{t.run.history} ({runs.length - 1})</summary>
            <ul className="mt-3 space-y-6">{runs.slice(1).map(r => <li key={r.id} className="rounded-xl border border-border p-4"><RunTimeline run={slimRun(r)} lang={lang} /></li>)}</ul>
          </details>
        )}
      </Card>
    </>
  );
}

/** لوحة الأسرة: سؤال واحد، ثم الخطة بعد موافقة المعلمة فقط. */
export function FamilyAgent({ skillId, state, question: q, lang }: { skillId: string; state: SkillState; question: FamilyQuestion | null; lang: Lang }) {
  const { plan, completed } = state;
  // سؤال أُجيب قبل نهاية آخر تجربة لا يحجب نتيجتها
  const asked = q && (!completed?.completed_at || q.created_at > completed.completed_at);
  const t = dict(lang);
  return (
    <>
      <AgentPulse skillId={skillId} v={versionOf(null, state.latestPlan, q)} run={null} lang={lang} />
      {plan ? (
        <Card className="space-y-4" data-testid="family-agent">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="me-auto">{t.family.plan}</CardTitle>
            <Badge tone={plan.status === "active" ? "success" : "primary"}>{t.family.statuses[plan.status]}</Badge>
          </div>
          <PlanBody plan={plan} lang={lang} />
          {(plan.status === "teacher_approved" || plan.status === "active") &&
            <FamilyPlanControls key={`${plan.id}:${plan.version}:${plan.status}`} skillId={skillId} plan={{ id: plan.id, version: plan.version }} lang={lang} active={plan.status === "active"} />}
        </Card>
      ) : asked ? (
        <Card tone="lavender" className="space-y-4" data-testid="family-agent">
          <CardTitle>{t.family.question}</CardTitle>
          <p className="text-lg">{q.question[lang]}</p>
          {q.answer
            ? <p role="status">{t.family.yourAnswer}: <b>{t.answers[q.answer as Answer]}</b>. {t.family.thanks}</p>
            : <QuestionForm key={q.id} skillId={skillId} runId={q.id} lang={lang} />}
        </Card>
      ) : completed?.outcome && <OutcomeCard outcome={completed.outcome} lang={lang} />}
    </>
  );
}
