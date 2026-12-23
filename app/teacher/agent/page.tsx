import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { UserRound } from "lucide-react";
import { BackLink } from "@/components/back-link";
import { LangToggle } from "@/components/lang";
import { DemoScan, KeepFresh } from "@/components/skills/agent-controls";
import { DemoBar } from "@/components/skills/demo-bar";
import { LoadFailure } from "@/components/skills/failure";
import { PlanReview, slimRun } from "@/components/skills/agent-section";
import { RunTimeline } from "@/components/skills/run-timeline";
import { Badge } from "@/components/ui/badge";
import { Card, CardTitle } from "@/components/ui/card";
import type { HandReason } from "@/lib/agent/core";
import { demoTools, skillAgentEnabled } from "@/lib/agent/enabled";
import { dueTrigger, loadTeacherBoard, type RunStatus } from "@/lib/agent/service";
import { requireRole } from "@/lib/auth";
import { skillText } from "@/lib/skills/catalog";
import { todayISO } from "@/lib/dates";
import { dict, formatDay, formatTime, nameIn } from "@/lib/i18n";
import { getLang } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";

const DOT: Record<RunStatus, string> = {
  running: "bg-sky", question: "bg-lavender", answered: "bg-lavender", drafted: "bg-primary", no_action: "bg-border", handed: "bg-warning", reviewed: "bg-success", closed: "bg-border", failed: "bg-gentle-red",
};
export async function generateMetadata(): Promise<Metadata> {
  const t = dict(await getLang());
  return { title: `${t.teacher.link} — ${t.appName}` };
}
export const maxDuration = 60;

export default async function AgentBoard() {
  const [profile, lang] = await Promise.all([requireRole("teacher"), getLang()]);
  if (!skillAgentEnabled()) notFound();
  const t = dict(lang), today = todayISO();
  const board = await loadTeacherBoard(await createClient()).catch(() => null);
  if (!board) return <Card><LoadFailure lang={lang} /></Card>;

  const skills = board.skills.map(s => ({ ...s, name: nameIn(s.student.full_name, lang), latest: s.runs[0], due: dueTrigger(s.plans, s.runs), open: s.plans.find(p => ["draft", "family_accepted", "revision_requested"].includes(p.status)) }));
  const runs = skills.flatMap(s => s.runs.filter(r => todayISO(new Date(r.created_at)) === today).map(r => ({ r, s }))).sort((a, b) => b.r.created_at.localeCompare(a.r.created_at));
  const inbox = skills.filter(s => s.open);
  const attention = skills.filter(s => s.latest?.status === "handed" && (s.latest.reason === "trial_ended" || !s.plans.some(p => !["rejected", "completed"].includes(p.status))));
  const stats = [[t.teacher.runs, runs.length], [t.teacher.questions, skills.filter(s => s.runs.some(r => r.status === "question")).length], [t.teacher.pending, inbox.length + attention.length]] as const;
  return (
    <div>
      <KeepFresh />
      <BackLink href="/teacher">{t.back}</BackLink>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><p className="text-sm text-muted">{formatDay(today, lang)}</p><h1 className="text-2xl font-bold">{t.teacher.title}</h1></div>
        <LangToggle lang={lang} />
      </div>
      <dl className="mt-5 grid grid-cols-3 gap-2 sm:gap-3">
        {stats.map(([label, n]) => <div key={label} className="flex flex-col-reverse justify-end rounded-2xl border border-border bg-surface p-3 sm:p-4"><dt className="text-xs text-muted sm:text-sm">{label}</dt><dd className="text-2xl font-bold tabular-nums">{n}</dd></div>)}
      </dl>

      {demoTools(profile) && <div className="mt-4 space-y-3"><DemoBar lang={lang} to="/teacher/agent" /><DemoScan lang={lang} /></div>}

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
        <div className="min-w-0 space-y-6">
          {attention.length > 0 && (
            <section aria-label={t.teacher.attention} className="space-y-3">
              <h2 className="text-lg font-semibold">{t.teacher.attention}</h2>
              {attention.map(s => (
                <Link key={s.id} href={`/teacher/agent/${s.student_id}`} className="block rounded-2xl border border-warning/50 bg-warning-soft p-4 text-warning-ink"><b>{s.name}</b><span className="block text-sm">{t.teacher.handed[s.latest.reason as HandReason]}</span></Link>
              ))}
            </section>
          )}
          <section aria-label={t.teacher.approvals} data-testid="approvals" className="space-y-3">
            <h2 className="text-lg font-semibold">{t.teacher.approvals}</h2>
            {!inbox.length && <Card><p className="text-muted">{t.teacher.noApprovals}</p></Card>}
            {inbox.map(s => (
              <Card key={s.id} className="space-y-4">
                <div className="flex flex-wrap items-center gap-2"><CardTitle className="me-auto"><Link className="hover:underline" href={`/teacher/agent/${s.student_id}`}>{s.name}</Link></CardTitle><Badge tone="primary">{t.status[s.open!.status]}</Badge></div>
                <PlanReview plan={s.open!} run={s.runs.find(r => r.id === s.open!.run_id)} skillId={s.id} lang={lang} />
              </Card>
            ))}
          </section>
          <section aria-label={t.teacher.students} className="space-y-3">
            <h2 className="text-lg font-semibold">{t.teacher.students}</h2>
            {!skills.length && !board.unassigned.length && <Card><p className="text-muted">{t.teacher.noStudents}</p></Card>}
            <ul className="space-y-2">
              {skills.map(s => (
                <li key={s.id}><Link href={`/teacher/agent/${s.student_id}`} className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-4 hover:border-primary/40">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary"><UserRound className="h-5 w-5" aria-hidden /></span>
                  <span className="min-w-0 flex-1"><span className="block font-semibold">{s.name}</span><span className="block text-sm text-muted"><span dir="auto">{skillText(s, lang).name}</span></span>{s.due && <span className="block text-sm text-sky-ink">{t.teacher.due[s.due.trigger]}</span>}</span>
                  <span className="text-sm text-primary">{t.teacher.open}</span>
                </Link></li>
              ))}
              {board.unassigned.map(s => (
                <li key={s.id}><Link href={`/teacher/agent/${s.id}/skill`} className="flex items-center gap-3 rounded-2xl border border-dashed border-border bg-surface p-4 hover:border-primary/40">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-border/60"><UserRound className="h-5 w-5" aria-hidden /></span>
                  <span className="min-w-0 flex-1"><span className="block font-semibold">{nameIn(s.full_name, lang)}</span><span className="block text-sm text-muted">{t.choose.none}</span></span>
                  <span className="text-sm text-primary">{t.choose.assign}</span>
                </Link></li>
              ))}
            </ul>
          </section>
        </div>

        <section aria-label={t.teacher.runsList} data-testid="today-runs" className="min-w-0 space-y-3">
          <h2 className="text-lg font-semibold">{t.teacher.runsList}</h2>
          {!runs.length && <Card><p className="text-muted">{t.teacher.none}</p></Card>}
          {runs.map(({ r, s }) => {
            const last = r.steps.at(-1);
            return (
              <details key={r.id} className="rounded-2xl border border-border bg-surface">
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 p-4">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${DOT[r.status]}`} aria-hidden />
                  <span className="min-w-0 flex-1"><span className="block text-sm text-muted">{formatTime(r.created_at, lang)} · {s.name} · {t.run.triggers[r.trigger]}{r.due && ` · ${t.run.triggers[r.due]}`}</span><span className="block font-medium">{last?.tool === "decide" ? t.run.stepText("decide", last.data).result : t.run.statuses[r.status]}</span></span>
                  <Badge>{t.run.statuses[r.status]}</Badge>
                </summary>
                <div className="border-t border-border p-4"><RunTimeline run={slimRun(r)} lang={lang} /></div>
              </details>
            );
          })}
        </section>
      </div>
    </div>
  );
}
