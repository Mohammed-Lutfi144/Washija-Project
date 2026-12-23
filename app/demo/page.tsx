import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CalendarHeart, GraduationCap } from "lucide-react";
import { demoSignIn } from "@/app/actions/auth";
import { AuthShell } from "@/components/auth-shell";
import { LangToggle } from "@/components/lang";
import { DemoBar } from "@/components/skills/demo-bar";
import { SignInStatus } from "@/components/skills/sign-in-status";
import { SubmitButton } from "@/components/submit-button";
import { Badge } from "@/components/ui/badge";
import { skillAgentEnabled } from "@/lib/agent/enabled";
import { dict } from "@/lib/i18n";
import { getLang } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = dict(await getLang());
  return { title: `${t.demo.title} — ${t.appName}`, robots: { index: false } };
}

/** إجراء الدخول وإعادة العرض. */
export const maxDuration = 60;

async function Entry({ searchParams }: Pick<PageProps<"/demo">, "searchParams">) {
  const [lang, { error }] = await Promise.all([getLang(), searchParams]); // قراءة الطلب أولًا، فلا يُثبَّت العلم وقت البناء
  if (!skillAgentEnabled()) notFound();
  const t = dict(lang).demo;
  return (
    <AuthShell title={t.title} subtitle={t.tagline} footer={t.note}>
      <div className="mb-5 flex items-center justify-between gap-2"><Badge tone="warning">{dict(lang).fictional}</Badge><LangToggle lang={lang} /></div>
      <p className="mb-6">{t.intro}</p>
      {(error === "teacher" || error === "parent") && (
        <form action={demoSignIn} role="alert" data-testid="sign-in-error" className="mb-4 space-y-2 rounded-xl bg-gentle-red-soft p-3 text-gentle-red-ink">
          <p>{t.signInFailed}</p>
          <input type="hidden" name="next" value="agent" />
          <SubmitButton name="role" value={error} variant="secondary" pendingText={t.entering}>{dict(lang).retry}</SubmitButton>
        </form>
      )}
      <form action={demoSignIn} className="flex flex-col gap-3">
        <input type="hidden" name="next" value="agent" />
        <SubmitButton name="role" value="teacher" size="lg" pendingText={t.entering}><GraduationCap className="h-5 w-5" aria-hidden />{t.teacher}</SubmitButton>
        <SubmitButton name="role" value="parent" variant="secondary" size="lg" pendingText={t.entering}><CalendarHeart className="h-5 w-5" aria-hidden />{t.parent}</SubmitButton>
        <SignInStatus lang={lang} />
      </form>
      <div className="mt-6"><DemoBar lang={lang} /></div>
    </AuthShell>
  );
}

export default function DemoPage({ searchParams }: PageProps<"/demo">) {
  return <Suspense><Entry searchParams={searchParams} /></Suspense>;
}
