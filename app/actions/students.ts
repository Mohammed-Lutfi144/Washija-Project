"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { logAudit } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { appBaseUrl, issueInvite } from "@/lib/invites";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors, studentSchema } from "@/lib/validation";

export type ParentLink = { url: string; guardianName: string; childName: string; expiresAt: string; kind: "join" | "relogin" };

export type StudentFormState =
  | { ok: true; studentId: string; invite: ParentLink | null }
  | { ok?: false; error?: string; fields?: Record<string, string> }
  | null;

function parseStudent(formData: FormData) {
  const raw = Object.fromEntries(formData);
  return studentSchema.safeParse({
    ...raw,
    gender: raw.gender || null,
    iep_goals: formData.getAll("iep_goals").map(String),
  });
}

/**
 * إضافة طالب ثم إنشاء رابط دعوة ولي الأمر فورًا (PLAN-ACCOUNTS 6).
 * الرابط يُعاد إلى الشاشة فقط (لا في عنوان URL ولا في التخزين)، ولا يظهر بعد مغادرتها.
 */
export async function createStudent(_: StudentFormState, formData: FormData): Promise<StudentFormState> {
  const profile = await requireRole("teacher");
  const parsed = parseStudent(formData);
  if (!parsed.success) return { error: "راجع الحقول المحددة.", fields: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("students")
    .insert({ ...parsed.data, teacher_id: profile.id })
    .select("id, school_id, full_name, guardian_name")
    .single();
  if (error || !data) return { error: "تعذّر حفظ الطالب الآن، حاول مرة أخرى." };

  let invite: ParentLink | null = null;
  try {
    const admin = createAdminClient();
    const link = await issueInvite(admin, {
      studentId: data.id,
      schoolId: data.school_id,
      kind: "join",
      createdBy: profile.id,
      baseUrl: appBaseUrl((await headers()).get("origin")),
    });
    await logAudit(admin, { actor_id: profile.id, school_id: data.school_id, action: "invite.create", target_type: "student", target_id: data.id, meta: { kind: "join" } });
    invite = { ...link, guardianName: data.guardian_name ?? "", childName: data.full_name, kind: "join" };
  } catch {
    // الطالب حُفظ؛ يمكن إنشاء الرابط لاحقًا من صفحة الطالب
  }
  return { ok: true, studentId: data.id, invite };
}

export async function updateStudent(studentId: string, _: StudentFormState, formData: FormData): Promise<StudentFormState> {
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
