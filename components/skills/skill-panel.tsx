import Link from "next/link";
import { FamilyAgent, TeacherAgent } from "@/components/skills/agent-section";
import { LoadFailure } from "@/components/skills/failure";
import { GapCard } from "@/components/skills/gap-card";
import { ObservationCard } from "@/components/skills/observation-card";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import type { FamilyQuestion } from "@/lib/agent/pulse";
import { loadSkillState } from "@/lib/agent/service";
import type { ObservationEnvironment } from "@/lib/contracts/agent";
import { dict, formatDay, type Lang } from "@/lib/i18n";
import { skillText } from "@/lib/skills/catalog";
import { loadSkillCard, type LastObservation } from "@/lib/skills/load-card";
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
export async function SkillPanel({ studentId, observerId, environment, lang, demo = false }: { studentId: string; observerId: string; environment: ObservationEnvironment; lang: Lang; demo?: boolean }) {
  const db = await createClient();
  const t = dict(lang);
  const card = await loadSkillCard(db, studentId, observerId, environment);
  if (card?.state === "unassigned" && environment === "school") {
    return <Card className="space-y-4"><p className="text-muted">{t.choose.none}</p><Link href={`/teacher/agent/${studentId}/skill`} className={buttonClasses()}>{t.choose.assign}</Link></Card>;
  }
  if (card?.state !== "ready") return <Card>{card?.state === "error" ? <LoadFailure lang={lang} /> : <p className="text-muted">{t.family.none}</p>}</Card>;
  const { skill, last } = card, home = environment === "home";
  const [state, question] = await Promise.all([
    loadSkillState(db, skill.id).catch(() => null),
    home ? db.rpc("skill_question", { p_skill: skill.id }) : null,
  ]);
  const text = skillText(skill, lang);
  const saved = home ? skill.home_place : skill.school_place, hints = home ? "homeHints" : "schoolHints";
  // الأماكن المقترحة تُترجم، وما كتبته المعلمة يبقى كما هو
  const known = [dict("ar"), dict("en")].map(d => d.choose[hints].indexOf(saved ?? "")).find(i => i >= 0);
  const place = known === undefined ? saved : t.choose[hints][known];
  const measured = state && (!state.completed || state.trial || state.current.totals.school.opportunities + state.current.totals.home.opportunities > 0);
  const record = (
    <Card className="space-y-4">
      <div><CardTitle dir="auto">{text.name}</CardTitle><p dir="auto" className="mt-1 text-muted">{text.definition}</p>
        <p className="mt-2 text-sm font-medium">{t.choose.goalIs(skill.goal_percent)}{place && <> · <span dir="auto">{place}</span></>}</p>
        {!home && <Link href={`/teacher/agent/${studentId}/skill`} className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">{t.choose.link}</Link>}
      </div>
      {last && <LastSummary last={last} lang={lang} />}
      <ObservationCard studentSkillId={skill.id} environment={environment} lang={lang} />
    </Card>
  );
  const gap = measured && <GapCard m={state.current} trial={state.trial} forecast={state.forecast} goal={skill.goal_percent} lang={lang} />;
  if (!state) return <div className="space-y-4">{record}<Card><LoadFailure lang={lang} /></Card></div>;
  if (home) return <div className="space-y-4"><FamilyAgent skillId={skill.id} state={state} question={(question?.data as FamilyQuestion[] | null)?.[0] ?? null} lang={lang} />{record}{gap}</div>;
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <div className="min-w-0 space-y-4">{gap}{record}</div>
      <div className="min-w-0 space-y-4"><TeacherAgent skillId={skill.id} state={state} lang={lang} demo={demo} /></div>
    </div>
  );
}
