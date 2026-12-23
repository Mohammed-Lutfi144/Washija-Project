import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { BackLink } from "@/components/back-link";
import { LangToggle } from "@/components/lang";
import { DemoBar } from "@/components/skills/demo-bar";
import { SkillPanel } from "@/components/skills/skill-panel";
import { demoTools, skillAgentEnabled } from "@/lib/agent/enabled";
import { requireRole } from "@/lib/auth";
import { dict, nameIn } from "@/lib/i18n";
import { getLang } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = dict(await getLang());
  return { title: `${t.teacher.link} — ${t.appName}` };
}
/** الوكيل يكمل بعد الرد داخل after(). */
export const maxDuration = 60;

export default async function StudentAgentPage({ params }: PageProps<"/teacher/agent/[studentId]">) {
  const [profile, lang, { studentId }] = await Promise.all([requireRole("teacher"), getLang(), params]);
  if (!skillAgentEnabled() || !z.uuid().safeParse(studentId).success) notFound();
  const t = dict(lang);
  const { data: student } = await (await createClient()).from("students").select("id, full_name, need_type").eq("id", studentId).maybeSingle<{ id: string; full_name: string; need_type: string }>();
  // طالب أضافه زائر ثم أعيد العرض إلى بدايته
  if (!student && demoTools(profile)) redirect("/teacher/agent");
  if (!student) notFound();
  return (
    <div>
      <BackLink href="/teacher/agent">{t.teacher.title}</BackLink>
      <div className="mb-5 flex items-start justify-between gap-3">
        <div className="min-w-0"><h1 className="text-2xl font-bold">{nameIn(student.full_name, lang)}</h1><p className="text-sm text-muted">{t.needs[student.need_type] ?? student.need_type}</p></div>
        <LangToggle lang={lang} />
      </div>
      {demoTools(profile) && <div className="mb-4"><DemoBar lang={lang} to="/teacher/agent" /></div>}
      <SkillPanel studentId={student.id} observerId={profile.id} environment="school" lang={lang} demo={demoTools(profile)} />
    </div>
  );
}
