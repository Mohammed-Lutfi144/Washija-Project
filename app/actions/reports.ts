"use server";

import { redirect } from "next/navigation";
import { reportEditSchema } from "@/lib/ai/schemas";
import { requireRole } from "@/lib/auth";
import { generateReportForLog } from "@/lib/reports/generate";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors } from "@/lib/validation";

export type ReportEditState = { ok?: boolean; error?: string; fields?: Record<string, string> } | null;

const lines = (v: FormDataEntryValue | null) =>
  String(v ?? "")
    .split(/\r?\n/)
    .map((s) => s.replace(/^\s*(\d+[.)-]|[-•●])\s*/, "").trim())
    .filter(Boolean);

const nullable = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  return s === "" ? null : s;
};

/** تعديل المعلم لنص التقرير (الإنسان في الحلقة) — قبل قراءة الأهل أو بعدها. */
export async function updateReport(logId: string, _: ReportEditState, formData: FormData): Promise<ReportEditState> {
  await requireRole("teacher");
  const duration = nullable(formData.get("duration_minutes"));
  const parsed = reportEditSchema.safeParse({
    greeting: formData.get("greeting"),
    learned: formData.get("learned"),
    behavior: formData.get("behavior"),
    highlight: nullable(formData.get("highlight")),
    teacher_message: nullable(formData.get("teacher_message")),
    activity: {
      title: formData.get("title"),
      why: formData.get("why"),
      steps: lines(formData.get("steps")),
      materials: lines(formData.get("materials")),
      duration_minutes: duration === null ? null : Number(duration),
      tip: formData.get("tip"),
    },
    encouragement: formData.get("encouragement"),
  });
  if (!parsed.success) {
    // مسارات activity.x تُعرض تحت حقولها بأسمائها المختصرة
    const f = fieldErrors(parsed.error);
    for (const issue of parsed.error.issues) if (issue.path[0] === "activity") f[String(issue.path[1])] ??= issue.message;
    return { error: "راجع الحقول المحددة.", fields: f };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.from("reports").update({ content: parsed.data }).eq("log_id", logId).select("id");
  if (error || !data?.length) return { error: "تعذّر حفظ التعديل الآن، حاول مرة أخرى." };
  return { ok: true };
}

/** إعادة توليد التقرير بالذكاء (يستبدل النص الحالي). */
export async function regenerateReport(logId: string): Promise<void> {
  await requireRole("teacher");
  const supabase = await createClient();
  let source: "ai" | "fallback" | "none" = "none";
  try {
    source = (await generateReportForLog(supabase, logId))?.source ?? "none";
  } catch {
    source = "none";
  }
  redirect(`/teacher/reports/${logId}?regen=${source}`);
}
