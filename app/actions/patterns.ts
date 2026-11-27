"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import type { ScopeResult } from "@/lib/patterns/analyze";
import { analyzeNowForTeacher } from "@/lib/patterns/run";
import { createClient } from "@/lib/supabase/server";

export type AnalyzeState = { ok?: boolean; error?: string; results?: ScopeResult[]; alerts?: number } | null;

/** زر «حلّل الآن» في ملف الطالب. */
export async function analyzeNow(studentId: string): Promise<AnalyzeState> {
  await requireRole("teacher");
  const res = await analyzeNowForTeacher(studentId);
  if (!res.ok) return { error: "لم نجد هذا الطالب ضمن طلابك." };
  return { ok: true, results: res.results, alerts: res.alerts };
}

const reviewSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  title: z.string().trim().min(3, "العنوان قصير جدًا").max(90).optional(),
  description: z.string().trim().min(10, "الوصف قصير جدًا").max(400).optional(),
  comment: z
    .string()
    .trim()
    .max(300)
    .optional()
    .transform((v) => (v ? v : null)),
});

export type ReviewState = { ok?: boolean; error?: string } | null;

/** اعتماد / تعديل ثم اعتماد / رفض نمط، مع تعليق اختياري. RLS: المعلم لطلابه فقط. */
export async function reviewPattern(patternId: string, formData: FormData): Promise<ReviewState> {
  await requireRole("teacher");
  const parsed = reviewSchema.safeParse({
    decision: formData.get("decision"),
    title: formData.get("title") ?? undefined,
    description: formData.get("description") ?? undefined,
    comment: formData.get("comment") ?? undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" };
  const { decision, title, description, comment } = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("patterns")
    .update({ status: decision, teacher_comment: comment, ...(title ? { title } : {}), ...(description ? { description } : {}) })
    .eq("id", patternId)
    .select("id");
  if (error || !data?.length) return { error: "تعذّر الحفظ الآن، حاول مرة أخرى." };
  revalidatePath("/teacher", "layout");
  return { ok: true };
}

/** إخفاء تنبيه بعد الاطلاع عليه. */
export async function dismissAlert(alertId: string): Promise<void> {
  await requireRole("teacher");
  const supabase = await createClient();
  await supabase.from("alerts").update({ dismissed: true }).eq("id", alertId);
  revalidatePath("/teacher", "layout");
}
