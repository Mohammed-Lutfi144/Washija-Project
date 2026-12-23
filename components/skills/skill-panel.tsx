import { FamilyAgent, TeacherAgent } from "@/components/skills/agent-section";
import { GapCard } from "@/components/skills/gap-card";
import { ObservationCard } from "@/components/skills/observation-card";
import { Card, CardTitle } from "@/components/ui/card";
import type { FamilyQuestion } from "@/lib/agent/pulse";
import { loadSkillState } from "@/lib/agent/service";
import type { ObservationEnvironment } from "@/lib/contracts/agent";
import { dict, formatDay, type Lang } from "@/lib/i18n";
import { loadSkillCard, SKILL_KEY, type LastObservation } from "@/lib/skills/load-card";
import { createClient } from "@/lib/supabase/server";

function LastSummary({ last, lang }: { last: LastObservation; lang: Lang }) {
  const t = dict(lang).observe;
  return (
    <div data-testid="last-observation" className="rounded-xl bg-bg p-3 text-sm">
      <p className="font-medium">{t.last(formatDay(last.observed_on, lang))}</p>
      <p className="mt-1 text-muted">{last.status === "observed" ? t.summary(last.opportunities, last.independent, last.prompted) : `${t.statuses[last.status]}. ${t.notFailure}`}</p>
      <p className="mt-1 text-muted">{t.context}: <span dir="auto">{last.context}</span></p>
    </div>
  );
}

/** المهارة كاملة للمعلمة (المدرسة) أو الأسرة (البيت): الوكيل، والقياس، والتسجيل. */
export async function SkillPanel({ studentId, observerId, environment, lang }: { studentId: string; observerId: string; environment: ObservationEnvironment; lang: Lang }) {
  const db = await createClient();
  const t = dict(lang);
  const card = await loadSkillCard(db, studentId, observerId, environment);
  if (card?.state !== "ready") return <Card><p className="text-muted">{card?.state === "error" ? t.loadError : t.family.none}</p></Card>;
  const { skill, last } = card, home = environment === "home";
  const [state, question] = await Promise.all([
    loadSkillState(db, skill.id).catch(() => null),
    home ? db.rpc("skill_question", { p_skill: skill.id }) : null,
  ]);
  const text = t.skill?.[SKILL_KEY] ?? skill;
  const measured = state && (!state.completed || state.trial || state.current.totals.school.opportunities + state.current.totals.home.opportunities > 0);
  const record = (
    <Card className="space-y-4">
      <div><CardTitle>{text.name}</CardTitle><p className="mt-1 text-muted">{text.definition}</p></div>
      {last && <LastSummary last={last} lang={lang} />}
      <ObservationCard studentSkillId={skill.id} environment={environment} lang={lang} />
    </Card>
  );
  const gap = measured && <GapCard m={state.current} trial={state.trial} forecast={state.forecast} lang={lang} />;
  if (!state) return <div className="space-y-4">{record}<Card><p className="text-muted">{t.loadError}</p></Card></div>;
  if (home) return <div className="space-y-4"><FamilyAgent skillId={skill.id} state={state} question={(question?.data as FamilyQuestion[] | null)?.[0] ?? null} lang={lang} />{record}{gap}</div>;
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <div className="min-w-0 space-y-4">{gap}{record}</div>
      <div className="min-w-0 space-y-4"><TeacherAgent skillId={skill.id} state={state} lang={lang} /></div>
    </div>
  );
}
