import type { SupabaseClient } from "@supabase/supabase-js";
import { FamilyPlanControls, QuestionForm, RunAgentButton, TeacherPlanControls, TrialControls } from "@/components/skills/agent-controls";
import { gapText, OutcomeCard } from "@/components/skills/gap-card";
import { Badge } from "@/components/ui/badge";
import { Card, CardTitle } from "@/components/ui/card";
import { ANSWERS, CHANGES, ENV_LABEL, MIN_GAP, type Answer } from "@/lib/agent/rules";
import { skillDemoMode, trialPeriod, type PlanRow, type SkillState } from "@/lib/agent/service";
import type { InterventionStatus } from "@/lib/contracts/agent";
import { formatArabicDate, todayISO } from "@/lib/dates";

const STATUS: Record<InterventionStatus, string> = {
  draft: "مسودة بانتظار اعتمادك", teacher_approved: "بانتظار موافقة الأسرة", family_accepted: "وافقت الأسرة",
  active: "تجربة نشطة", rejected: "مرفوضة", revision_requested: "الأسرة تطلب تعديلًا", completed: "مكتملة",
};
const TOOLS: Record<string, string> = {
  check_data: "فحص كفاية البيانات", calculate_generalization_gap: "حساب الفارق", search_knowledge: "البحث في المعرفة",
  ask_family: "سؤال الأسرة", draft_plan: "إعداد المسودة", rejected_output: "مخرج رفضه الخادم",
};

function SourceBadge({ source }: { source: string }) {
  return source === "mock" ? <Badge tone="warning">محاكاة · دون نموذج</Badge> : <Badge tone="lavender">Gemini</Badge>;
}

function PlanBody({ plan }: { plan: PlanRow }) {
  return (
    <dl className="space-y-3">
      <div><dt className="text-sm text-muted">التغيير الوحيد · في {ENV_LABEL[plan.environment]}</dt><dd className="font-semibold" data-testid="plan-change">{CHANGES[plan.change]}</dd></div>
      <div><dt className="text-sm text-muted">الخطوة</dt><dd>{plan.action}</dd></div>
      <div><dt className="text-sm text-muted">فرضية نختبرها</dt><dd>{plan.hypothesis}</dd></div>
      <div><dt className="text-sm text-muted">المراجعة</dt><dd>{plan.review_date ? formatArabicDate(plan.review_date) : `بعد ${plan.review_days} أيام من بدء التجربة`}</dd></div>
    </dl>
  );
}

/** لوحة المعلم: خطوة الوكيل، الدليل، المسودة، والاعتماد. */
export function TeacherAgent({ skillId, state }: { skillId: string; state: SkillState }) {
  const { plan, completed, latestRun: run, current } = state;
  const demo = skillDemoMode();
  const ready = current.enough && Math.abs(current.gap.points ?? 0) >= MIN_GAP;
  const waiting = !plan && run?.status === "question";
  const answered = !plan && run?.status === "answered";
  return (
    <>
      {completed?.outcome && !plan && <OutcomeCard outcome={completed.outcome} period={trialPeriod(completed)} />}
      <Card className="space-y-4" data-testid="teacher-agent">
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="me-auto">وكيل تعميم المهارة</CardTitle>
          {plan && <Badge tone={plan.status === "active" ? "success" : "primary"}>{STATUS[plan.status]}</Badge>}
          {run && (plan || waiting || answered) && <SourceBadge source={run.source} />}
        </div>

        {run && (plan || waiting || answered) && (
          <div className="rounded-xl bg-bg p-3 text-sm">
            <p><span className="text-muted">الدليل: </span>المدرسة {run.evidence.totals.school.independent} من {run.evidence.totals.school.opportunities}، والبيت {run.evidence.totals.home.independent} من {run.evidence.totals.home.opportunities}. {gapText(run.evidence)}.</p>
            <p className="mt-1"><span className="text-muted">سؤال الأسرة: </span>{run.question}</p>
            <p className="mt-1"><span className="text-muted">الإجابة: </span>{run.answer ? ANSWERS[run.answer] : "بانتظار الأسرة"}</p>
          </div>
        )}

        {plan ? (
          <>
            <PlanBody plan={plan} />
            {plan.knowledge.length > 0 && (
              <p className="text-sm text-muted">مراجع: {plan.knowledge.map(k => k.title).join("، ")}</p>
            )}
            {plan.status === "revision_requested" && <p className="rounded-xl bg-warning-soft p-3 text-warning-ink">طلب الأسرة: {plan.decision_note ?? "دون تفاصيل"}. عدّل الخطة ثم اعتمدها من جديد.</p>}
            {plan.status === "active"
              ? <TrialControls skillId={skillId} demo={demo} canFinish={todayISO() >= plan.review_date! || (demo && current.totals.simulated)} />
              : <TeacherPlanControls key={plan.version} plan={{ id: plan.id, version: plan.version }} status={plan.status} hypothesis={plan.hypothesis} action={plan.action} />}
          </>
        ) : waiting ? (
          <p className="text-muted">وصل السؤال إلى الأسرة. تظهر الخطوة التالية بعد إجابتها.</p>
        ) : answered || ready ? (
          <RunAgentButton skillId={skillId} demo={demo} label={answered ? "أعدّ مسودة التجربة" : "حلّل الفارق"} />
        ) : (
          <p className="text-muted">{current.enough ? "الأداء متقارب بين المكانين، ولا حاجة إلى تجربة الآن." : "يبدأ التحليل بعد توفر ملاحظات كافية من المكانين."}</p>
        )}

        {run && run.tools.length > 0 && (plan || waiting || answered) && (
          <details className="text-sm">
            <summary className="cursor-pointer text-muted">خطوات الوكيل ({run.tools.length})</summary>
            <ol className="mt-2 list-inside list-decimal space-y-1">
              {run.tools.map((t, i) => <li key={i}>{TOOLS[t.name] ?? t.name}: {t.result}</li>)}
            </ol>
          </details>
        )}
      </Card>
    </>
  );
}

type FamilyQuestion = { id: string; question: string; answer: Answer | null; source: string };

/** لوحة الأسرة: سؤال واحد، ثم الخطة بعد اعتماد المعلم فقط. */
export async function FamilyAgent({ db, skillId, state }: { db: SupabaseClient; skillId: string; state: SkillState }) {
  const { plan, completed } = state;
  const { data } = plan ? { data: null } : await db.rpc("skill_question", { p_skill: skillId });
  const q = (data as FamilyQuestion[] | null)?.[0];
  if (plan) {
    const text: Partial<Record<InterventionStatus, string>> = {
      teacher_approved: "بانتظار موافقتكم", family_accepted: "وافقتم · بانتظار بدء المعلم", active: "تجربة نشطة", revision_requested: "أرسلنا طلب التعديل للمعلم",
    };
    return (
      <Card className="space-y-4" data-testid="family-agent">
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="me-auto">تجربة صغيرة لهذا الأسبوع</CardTitle>
          <Badge tone={plan.status === "active" ? "success" : "primary"}>{text[plan.status]}</Badge>
        </div>
        <PlanBody plan={plan} />
        {plan.status === "teacher_approved" && <FamilyPlanControls plan={{ id: plan.id, version: plan.version }} />}
      </Card>
    );
  }
  return (
    <>
      {q && (
        <Card tone="lavender" className="space-y-4" data-testid="family-agent">
          <div className="flex flex-wrap items-center gap-2"><CardTitle className="me-auto">سؤال واحد لكم</CardTitle>{q.source === "mock" && <SourceBadge source="mock" />}</div>
          <p>{q.question}</p>
          {q.answer ? <p role="status" className="text-muted">إجابتكم: {ANSWERS[q.answer]}. شكرًا لكم، يعدّ المعلم الخطوة التالية.</p> : <QuestionForm runId={q.id} />}
        </Card>
      )}
      {completed?.outcome && !q && <OutcomeCard outcome={completed.outcome} period={trialPeriod(completed)} />}
    </>
  );
}
