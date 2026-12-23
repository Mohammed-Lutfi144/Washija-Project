import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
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
  return { title: `${t.family.title} — ${t.appName}` };
}
/** الوكيل يكمل بعد الرد داخل after(). */
export const maxDuration = 60;

export default async function FamilySkillPage({ searchParams }: PageProps<"/parent/skill">) {
  const [profile, lang, { child: wanted }] = await Promise.all([requireRole("parent"), getLang(), searchParams]);
  if (!skillAgentEnabled()) notFound();
  const t = dict(lang);
  // RLS: أطفال هذه الأسرة فقط، فلا يفيد تغيير المعرّف في العنوان
  const { data } = await (await createClient()).from("students").select("id, full_name").order("full_name");
  const children = data ?? [];
  const child = children.find(c => c.id === wanted) ?? children[0];
  if (!child) notFound();
  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><p className="text-sm text-muted">{t.family.hello(nameIn(profile.full_name, lang))}</p><h1 className="text-2xl font-bold">{t.family.title} · {nameIn(child.full_name, lang)}</h1></div>
        <LangToggle lang={lang} />
      </div>
      {demoTools(profile) && <DemoBar lang={lang} to="/parent/skill" />}
      {children.length > 1 && (
        <nav aria-label={t.family.children} className="flex flex-wrap gap-2">
          {children.map(c => (
            <Link key={c.id} href={`/parent/skill?child=${c.id}`} aria-current={c.id === child.id ? "page" : undefined}
              className={`inline-flex min-h-11 items-center rounded-full border px-4 text-sm ${c.id === child.id ? "border-primary bg-primary-soft font-medium text-primary-ink" : "border-border bg-surface"}`}>{nameIn(c.full_name, lang)}</Link>
          ))}
        </nav>
      )}
      <SkillPanel key={child.id} studentId={child.id} observerId={profile.id} environment="home" lang={lang} />
    </div>
  );
}
