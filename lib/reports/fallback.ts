import type { ReportContent } from "./types";

type FallbackInput = {
  studentName: string;
  learned_today: string;
  behavior_notes: string;
  strengths_today?: string | null;
  teacher_notes?: string | null;
  activity?: {
    title: string;
    goal?: string | null;
    instructions: string;
    duration_minutes?: number | null;
  } | null;
};

/** يقسم نص طريقة التنفيذ إلى خطوات: على الأسطر، أو النقاط المرقمة، أو الجمل. */
export function splitSteps(text: string): string[] {
  const byLine = text
    .split(/\r?\n|(?:^|\s)[-•●]\s+|(?:^|\s)\d+[.)-]\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const parts = byLine.length > 1 ? byLine : text.split(/[.،؛]\s+|\.$/).map((s) => s.trim()).filter(Boolean);
  return (parts.length ? parts : [text.trim()]).slice(0, 5);
}

/**
 * تقرير احتياطي يُبنى من كتابة المعلم مباشرة دون ذكاء اصطناعي،
 * يُستخدم عند فشل التوليد أو في البيانات التجريبية.
 */
export function buildFallbackReport(input: FallbackInput): ReportContent {
  const a = input.activity;
  return {
    greeting: `هذا ملخص يوم ${input.studentName} في المركز، شكرًا لمتابعتكم المستمرة.`,
    learned: input.learned_today.trim(),
    behavior: input.behavior_notes.trim(),
    highlight: input.strengths_today?.trim() || null,
    teacher_message: input.teacher_notes?.trim() || null,
    activity: {
      title: a?.title.trim() ?? "لا يوجد نشاط منزلي اليوم",
      why: a?.goal?.trim() || "تعزيز ما تعلّمه اليوم في البيت.",
      steps: a ? splitSteps(a.instructions) : [],
      materials: [],
      duration_minutes: a?.duration_minutes ?? null,
      tip: "اختاروا وقتًا هادئًا، وامدحوا كل محاولة مهما كانت صغيرة.",
    },
    encouragement: "كل دقيقة تقضونها مع طفلكم في النشاط تصنع فرقًا حقيقيًا.",
  };
}
