"use server";

import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors, studentSchema } from "@/lib/validation";
import type { FormState } from "./auth";

function parseStudent(formData: FormData) {
  const raw = Object.fromEntries(formData);
  return studentSchema.safeParse({
    ...raw,
    gender: raw.gender || null,
    iep_goals: formData.getAll("iep_goals").map(String),
  });
}

export async function createStudent(_: FormState, formData: FormData): Promise<FormState> {
  const profile = await requireRole("teacher");
  const parsed = parseStudent(formData);
  if (!parsed.success) return { error: "راجع الحقول المحددة.", fields: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("students")
    .insert({ ...parsed.data, teacher_id: profile.id })
    .select("id")
    .single();
  if (error || !data) return { error: "تعذّر حفظ الطالب الآن، حاول مرة أخرى." };

  redirect(`/teacher/students/${data.id}?new=1`);
}

export async function updateStudent(studentId: string, _: FormState, formData: FormData): Promise<FormState> {
  await requireRole("teacher");
  const parsed = parseStudent(formData);
  if (!parsed.success) return { error: "راجع الحقول المحددة.", fields: fieldErrors(parsed.error) };

  const supabase = await createClient();
  // RLS تضمن أن المعلم لا يعدّل إلا طلابه؛ صفر صفوف = ليس طالبه
  const { data, error } = await supabase.from("students").update(parsed.data).eq("id", studentId).select("id");
  if (error) return { error: "تعذّر حفظ التعديلات الآن، حاول مرة أخرى." };
  if (!data?.length) return { error: "لم نجد هذا الطالب ضمن طلابك." };

  redirect(`/teacher/students/${studentId}?saved=1`);
}
