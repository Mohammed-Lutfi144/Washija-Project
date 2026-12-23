import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { BackLink } from "@/components/back-link";
import { LangToggle } from "@/components/lang";
import { LoadFailure } from "@/components/skills/failure";
import { SkillForm, type CurrentSkill } from "@/components/skills/skill-form";
import { Card } from "@/components/ui/card";
import { skillAgentEnabled } from "@/lib/agent/enabled";
import { requireRole } from "@/lib/auth";
import { dict, nameIn } from "@/lib/i18n";
import { getLang } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = dict(await getLang());
  return { title: `${t.choose.title} — ${t.appName}` };
}

export default async function ChooseSkillPage({ params }: PageProps<"/teacher/agent/[studentId]/skill">) {
  const [profile, lang, { studentId }] = await Promise.all([requireRole("teacher"), getLang(), params]);
  if (!skillAgentEnabled() || !z.uuid().safeParse(studentId).success) notFound();
  const t = dict(lang), db = await createClient();
  const [{ data: student }, skill] = await Promise.all([
    db.from("students").select("id, full_name").eq("id", studentId).maybeSingle<{ id: string; full_name: string }>(),
    db.from("student_skills").select("skill_key, name, definition, goal_percent, school_place, home_place").eq("student_id", studentId).eq("is_active", true).maybeSingle<CurrentSkill>(),
  ]);
  if (!student) notFound();
  return (
    <div className="mx-auto max-w-3xl">
      <BackLink href={`/teacher/agent/${student.id}`}>{nameIn(student.full_name, lang)}</BackLink>
      <div className="mb-6 flex items-start justify-between gap-3">
        <div className="min-w-0"><h1 className="text-2xl font-bold">{t.choose.title}</h1><p className="mt-1 text-muted">{t.choose.hint}</p></div>
        <LangToggle lang={lang} />
      </div>
      {skill.error ? <Card><LoadFailure lang={lang} /></Card> : <SkillForm studentId={student.id} current={skill.data} lang={lang} />}
    </div>
  );
}
