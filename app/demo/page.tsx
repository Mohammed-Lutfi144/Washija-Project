import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CalendarHeart, GraduationCap } from "lucide-react";
import { demoSignIn } from "@/app/actions/auth";
import { AuthShell } from "@/components/auth-shell";
import { LangToggle } from "@/components/lang";
import { SubmitButton } from "@/components/submit-button";
import { Badge } from "@/components/ui/badge";
import { skillAgentEnabled } from "@/lib/agent/enabled";
import { dict } from "@/lib/i18n";
import { getLang } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "Skill Generalization Agent — وَشيجة", robots: { index: false } };

async function Entry() {
  const lang = await getLang(); // قراءة الطلب أولًا، فلا يُثبَّت العلم وقت البناء
  if (!skillAgentEnabled()) notFound();
  const t = dict(lang).demo;
  return (
    <AuthShell title={t.title} subtitle={t.tagline} footer={t.note}>
      <div className="mb-5 flex items-center justify-between gap-2"><Badge tone="warning">{dict(lang).fictional}</Badge><LangToggle lang={lang} /></div>
      <p className="mb-6">{t.intro}</p>
      <form action={demoSignIn} className="flex flex-col gap-3">
        <input type="hidden" name="next" value="agent" />
        <SubmitButton name="role" value="teacher" size="lg" pendingText={t.entering}><GraduationCap className="h-5 w-5" aria-hidden />{t.teacher}</SubmitButton>
        <SubmitButton name="role" value="parent" variant="secondary" size="lg" pendingText={t.entering}><CalendarHeart className="h-5 w-5" aria-hidden />{t.parent}</SubmitButton>
      </form>
    </AuthShell>
  );
}

export default function DemoPage() {
  return <Suspense><Entry /></Suspense>;
}
