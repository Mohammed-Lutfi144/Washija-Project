import Link from "next/link";
import { ChevronLeft, Sprout } from "lucide-react";
import { loadPlans } from "@/lib/agent/service";
import type { FamilyQuestion } from "@/lib/agent/pulse";
import { ar } from "@/lib/i18n/ar";
import { SKILL_KEY } from "@/lib/skills/load-card";
import { createClient } from "@/lib/supabase/server";

/** بطاقة تفتح صفحات الوكيل من الصفحات العربية القائمة. يستدعيها من تحقق من ENABLE_SKILL_AGENT. */
export function SkillLink({ href, title = ar.teacher.link, hint = ar.teacher.linkHint, urgent = false }: { href: string; title?: string; hint?: string; urgent?: boolean }) {
  return (
    <Link href={href} className={`flex items-center gap-3 rounded-2xl border p-4 transition-colors hover:border-primary/40 ${urgent ? "border-primary/40 bg-primary-soft" : "border-border bg-surface"}`}>
      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-success-soft text-success-ink"><Sprout className="h-5 w-5" aria-hidden /></span>
      <span className="min-w-0 flex-1"><span className="block font-semibold">{title}</span><span className="text-sm text-muted">{hint}</span></span>
      <ChevronLeft className="h-5 w-5 text-muted" aria-hidden />
    </Link>
  );
}

/** null: لا تظهر البطاقة. لا تظهر للأسرة إلا إذا أُسندت مهارة. أي خطأ يخفي البطاقة ولا يعطل الصفحة. */
async function familyHint(studentId: string) {
  try {
    const db = await createClient();
    const { data: skill } = await db.from("student_skills").select("id").eq("student_id", studentId).eq("skill_key", SKILL_KEY).eq("is_active", true).maybeSingle<{ id: string }>();
    if (!skill) return null;
    const [plans, question] = await Promise.all([loadPlans(db, skill.id), db.rpc("skill_question", { p_skill: skill.id })]);
    const open = (question.data as FamilyQuestion[] | null)?.[0];
    const plan = plans[0]?.status === "teacher_approved", asked = !plan && !!open && !open.answer;
    return { urgent: plan || asked, hint: plan ? ar.family.linkPlan : asked ? ar.family.linkQuestion : ar.family.linkOpen };
  } catch {
    return null;
  }
}

export async function FamilySkillLink({ studentId }: { studentId: string }) {
  const card = await familyHint(studentId);
  return card && <SkillLink href="/parent/skill" title={ar.family.link} {...card} />;
}
