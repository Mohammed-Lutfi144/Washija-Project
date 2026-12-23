import { FamilyAgent, TeacherAgent } from "@/components/skills/agent-section";
import { GapCard } from "@/components/skills/gap-card";
import { ObservationCard } from "@/components/skills/observation-card";
import { Card, CardTitle } from "@/components/ui/card";
import { loadSkillState } from "@/lib/agent/service";
import { requireRole } from "@/lib/auth";
import type { ObservationEnvironment } from "@/lib/contracts/agent";
import { formatArabicDate } from "@/lib/dates";
import { loadSkillCard, type LastObservation } from "@/lib/skills/load-card";
import { createClient } from "@/lib/supabase/server";

function LastSummary({ last }: { last: LastObservation }) {
  const day = formatArabicDate(last.observed_on);
  return (
    <div data-testid="last-observation" className="rounded-xl bg-bg p-3 text-sm">
      <p className="font-medium">آخر ملاحظة سجّلتها · {day}</p>
      {last.status === "observed" ? (
        <p className="mt-1 text-muted">
          الفرص {last.opportunities} · باستقلالية {last.independent} · بعد تلميح {last.prompted} · لم تُستخدم المهارة{" "}
          {last.opportunities - last.independent - last.prompted}
        </p>
      ) : (
        <p className="mt-1 text-muted">
          {last.status === "no_opportunity" ? "لم تتح فرصة." : "تعذّرت الملاحظة."} لا يُحسب ذلك إخفاقًا.
        </p>
      )}
      <p className="mt-1 text-muted">السياق: {last.context}</p>
    </div>
  );
}

/** لوحة المهارة للمعلم (المدرسة) أو الأسرة (البيت). يستدعيها من تحقق من ENABLE_SKILL_AGENT. */
export async function ObservationPanel({ studentId, environment }: { studentId: string; environment: ObservationEnvironment }) {
  const profile = await requireRole(environment === "school" ? "teacher" : "parent");
  const db = await createClient();
  const card = await loadSkillCard(db, studentId, profile.id, environment);
  if (!card) return null;
  if (card.state !== "ready") {
    return (
      <Card>
        <CardTitle>متابعة المهارة</CardTitle>
        <p className="mt-2 text-muted">
          {card.state === "unassigned" ? "لم تُسند مهارة لهذا الطالب بعد." : "تعذّر تحميل المهارة الآن. حدّث الصفحة بعد قليل."}
        </p>
      </Card>
    );
  }
  const state = await loadSkillState(db, card.skill.id).catch(() => null);
  return (
    <section aria-label="متابعة المهارة" className="space-y-4">
      {state && environment === "home" && <FamilyAgent db={db} skillId={card.skill.id} state={state} />}
      <Card className="space-y-4">
        <div>
          <CardTitle>{card.skill.name}</CardTitle>
          <p className="mt-1 text-muted">{card.skill.definition}</p>
        </div>
        {card.last && <LastSummary last={card.last} />}
        <ObservationCard studentSkillId={card.skill.id} environment={environment} />
      </Card>
      {state ? (
        <>
          <GapCard m={state.current} trial={state.trial} forecast={state.forecast} />
          {environment === "school" && <TeacherAgent skillId={card.skill.id} state={state} />}
        </>
      ) : (
        <Card><p className="text-muted">تعذّر تحميل القياس الآن. التسجيل ما زال متاحًا.</p></Card>
      )}
    </section>
  );
}
