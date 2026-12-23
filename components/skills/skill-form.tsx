"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { assignSkill, type AssignResult } from "@/app/actions/skill-assign";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Input, Textarea } from "@/components/ui/input";
import { dict, placeIn, type Lang } from "@/lib/i18n";
import { CATALOG, catalogSkill, DEFAULT_GOAL, GOALS } from "@/lib/skills/catalog";
import { cn } from "@/lib/utils";

export type CurrentSkill = { skill_key: string; name: string; definition: string; goal_percent: number; school_place: string | null; home_place: string | null };

export function SkillForm({ studentId, current, lang }: { studentId: string; current: CurrentSkill | null; lang: Lang }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [problem, setProblem] = useState<Extract<AssignResult, { ok: false }>["code"] | "network" | null>(null);
  const customNow = !!current && !catalogSkill(current.skill_key);
  const [picked, setPicked] = useState(customNow ? "custom" : current?.skill_key ?? "");
  const [name, setName] = useState(customNow ? current.name : "");
  const [definition, setDefinition] = useState(customNow ? current.definition : "");
  const [goal, setGoal] = useState(current?.goal_percent ?? DEFAULT_GOAL);
  const [schoolPlace, setSchoolPlace] = useState(placeIn(current?.school_place ?? null, "schoolHints", lang) ?? "");
  const [homePlace, setHomePlace] = useState(placeIn(current?.home_place ?? null, "homeHints", lang) ?? "");
  const t = dict(lang), c = t.choose;
  const custom = picked === "custom";
  const sameText = customNow && custom && name.trim() === current.name && definition.trim() === current.definition;
  const replaces = !!current && !!picked && (custom ? !sameText : picked !== current.skill_key);
  const valid = !!picked && (!custom || (name.trim().length >= 3 && definition.trim().length >= 10));

  const save = () => start(async () => {
    setProblem(null);
    try {
      const res = await assignSkill({
        studentId, goal, schoolPlace, homePlace,
        skill: custom ? { kind: "custom", key: sameText ? current.skill_key : undefined, name, definition } : { kind: "catalog", key: picked },
      });
      if (res.ok) router.push(`/teacher/agent/${studentId}`);
      else setProblem(res.code);
    } catch {
      setProblem("network");
    }
  });
  const option = (key: string, title: string, text: string) => (
    <label key={key} className={cn("flex cursor-pointer gap-3 rounded-2xl border p-4 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-primary/40", picked === key ? "border-primary bg-primary-soft" : "border-border bg-surface hover:border-primary/40")}>
      <input type="radio" name="skill" value={key} checked={picked === key} onChange={() => setPicked(key)} className="mt-1.5 h-4 w-4 shrink-0 accent-primary" />
      <span className="min-w-0"><span className="block font-semibold">{title}</span><span className="block text-sm text-muted">{text}</span></span>
    </label>
  );
  const places = [["schoolPlace", c.schoolPlace, c.schoolHints, schoolPlace, setSchoolPlace], ["homePlace", c.homePlace, c.homeHints, homePlace, setHomePlace]] as const;

  return (
    <form className="space-y-6" onSubmit={e => { e.preventDefault(); if (valid && !pending) save(); }}>
      <fieldset>
        <legend className="mb-3 text-lg font-semibold">{c.skill}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {CATALOG.map(s => option(s.key, s.name[lang], s.definition[lang]))}
          {option("custom", c.custom, c.customHint)}
        </div>
      </fieldset>
      {custom && (
        <div className="space-y-3 rounded-2xl border border-border bg-surface p-4">
          <label className="block text-sm font-medium">{c.name}<Input name="skill-name" dir="auto" maxLength={80} value={name} placeholder={c.nameHint} onChange={e => setName(e.target.value)} className="mt-1" /></label>
          <label className="block text-sm font-medium">{c.definition}<Textarea name="skill-definition" dir="auto" rows={3} maxLength={400} value={definition} placeholder={c.definitionHint} onChange={e => setDefinition(e.target.value)} className="mt-1" /></label>
          <p className="text-sm text-muted">{c.noNames}</p>
        </div>
      )}
      <fieldset>
        <legend className="text-lg font-semibold">{c.goal}</legend>
        <p className="mt-1 mb-3 text-sm text-muted">{c.goalHint}</p>
        <div className="flex flex-wrap gap-2">{GOALS.map(g => <Chip key={g} selected={goal === g} onClick={() => setGoal(g)}>{g}%</Chip>)}</div>
      </fieldset>
      <fieldset>
        <legend className="text-lg font-semibold">{c.places}</legend>
        <p className="mt-1 mb-3 text-sm text-muted">{c.placesHint}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {places.map(([key, label, hints, value, set]) => (
            <div key={key}>
              <label className="block text-sm font-medium">{label} ({t.optional})<Input name={key} dir="auto" maxLength={80} value={value} onChange={e => set(e.target.value)} className="mt-1" /></label>
              <div className="mt-2 flex flex-wrap gap-2">{hints.map(h => <Chip key={h} selected={value === h} onClick={() => set(h)}>{h}</Chip>)}</div>
            </div>
          ))}
        </div>
      </fieldset>
      {replaces && <p className="rounded-xl bg-warning-soft p-3 text-sm text-warning-ink">{c.replaces}</p>}
      {problem && <p role="alert" className="rounded-xl bg-gentle-red-soft p-3 text-gentle-red-ink">{problem === "openPlan" ? c.openPlan : t.messages[problem]}</p>}
      <Button type="submit" className="w-full sm:w-auto" disabled={!valid || pending} aria-busy={pending}>{pending && <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden />}{c.save}</Button>
    </form>
  );
}
