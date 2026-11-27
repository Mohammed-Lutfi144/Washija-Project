"use server";

import { headers } from "next/headers";
import { z } from "zod";
import type { CreateState, Credentials, ResetState } from "@/app/actions/admin";
import { createAccount } from "@/lib/accounts/create";
import { generatePassword } from "@/lib/accounts/password";
import { usernameSchema, usernameToEmail } from "@/lib/accounts/username";
import { logAudit } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors } from "@/lib/validation";

/** كل عملية لمدير المدرسة تبدأ بفحص الدور ومدرسته على الخادم (PLAN-ACCOUNTS 7). */
async function schoolAdmin() {
  const me = await requireRole("school_admin");
  const admin = createAdminClient();
  const { data: school } = await admin.from("schools").select("id, name").eq("id", me.school_id!).single();
  return { me, admin, school: school! };
}

async function loginUrl(): Promise<string> {
  const base = process.env.NEXT_PUBLIC_APP_URL || (await headers()).get("origin") || "";
  return `${base.replace(/\/$/, "")}/login`;
}

/** المعلم المستهدف يجب أن يكون معلمًا في مدرسة المدير نفسها. */
async function ownTeacher(admin: ReturnType<typeof createAdminClient>, schoolId: string, teacherId: string) {
  const { data } = await admin.from("profiles").select("id, role, school_id, username, full_name").eq("id", teacherId).maybeSingle();
  return data && data.role === "teacher" && data.school_id === schoolId ? data : null;
}

const teacherSchema = z.object({
  full_name: z.string().trim().min(2, "أدخل اسم المعلم").max(80),
  username: usernameSchema,
});

/** إنشاء معلم: كلمة مرور مولَّدة تظهر مرة واحدة، وتغييرها إلزامي عند أول دخول. */
export async function createTeacher(_: CreateState, formData: FormData): Promise<CreateState> {
  const { me, admin, school } = await schoolAdmin();
  const parsed = teacherSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "راجع الحقول المحددة.", fields: fieldErrors(parsed.error) };
  const { full_name, username } = parsed.data;

  const { count } = await admin.from("profiles").select("id", { count: "exact", head: true }).eq("username", username);
  if (count) return { error: "راجع الحقول المحددة.", fields: { username: "اسم المستخدم مستخدم من قبل، عدّله قليلًا." } };

  const password = generatePassword();
  let id: string;
  try {
    id = await createAccount(admin, {
      email: usernameToEmail(username),
      password,
      role: "teacher",
      full_name,
      school_id: school.id,
      username,
      must_change_password: true,
      created_by: me.id,
    });
  } catch {
    return { error: "تعذّر إنشاء حساب المعلم الآن، حاول مرة أخرى." };
  }
  await logAudit(admin, { actor_id: me.id, school_id: school.id, action: "user.create", target_type: "profile", target_id: id, meta: { role: "teacher", username } });
  return {
    ok: true,
    schoolId: id, // يُستخدم لرابط صفحة المعلم بعد الإنشاء
    credentials: { loginUrl: await loginUrl(), username, password, fullName: full_name, schoolName: school.name, purpose: `معلمًا في ${school.name}` },
  };
}

/** إعادة تعيين كلمة مرور معلم من المدرسة نفسها (تظهر مرة واحدة، وتغييرها إلزامي). */
export async function resetTeacherPassword(teacherId: string): Promise<ResetState> {
  const { me, admin, school } = await schoolAdmin();
  const t = await ownTeacher(admin, school.id, teacherId);
  if (!t?.username) return { ok: false, error: "لم نجد هذا المعلم في مدرستك." };
  const password = generatePassword();
  const { error } = await admin.auth.admin.updateUserById(teacherId, { password });
  if (error) return { ok: false, error: "تعذّرت إعادة التعيين الآن، حاول مرة أخرى." };
  await admin.from("profiles").update({ must_change_password: true }).eq("id", teacherId);
  await logAudit(admin, { actor_id: me.id, school_id: school.id, action: "password.reset", target_type: "profile", target_id: teacherId, meta: { username: t.username } });
  const credentials: Credentials = { loginUrl: await loginUrl(), username: t.username, password, fullName: t.full_name, schoolName: school.name, purpose: `معلمًا في ${school.name}` };
  return { ok: true, credentials };
}

/** إيقاف/تفعيل معلم (لا يُحذف معلم؛ الإيقاف يمنع الدخول فورًا). */
export async function setTeacherActive(teacherId: string, active: boolean): Promise<{ error?: string }> {
  const { me, admin, school } = await schoolAdmin();
  const t = await ownTeacher(admin, school.id, teacherId);
  if (!t) return { error: "لم نجد هذا المعلم في مدرستك." };
  const { error } = await admin.from("profiles").update({ is_active: active }).eq("id", teacherId);
  if (error) return { error: "تعذّر الحفظ الآن." };
  await logAudit(admin, { actor_id: me.id, school_id: school.id, action: active ? "user.activate" : "user.deactivate", target_type: "profile", target_id: teacherId, meta: { username: t.username } });
  return {};
}

/**
 * نقل طلاب معلم إلى معلم آخر في المدرسة نفسها، عبر الدالة transfer_students
 * (تتحقق من المدير ومدرسته وحالة المعلم المستقبِل، وتسجّل في التدقيق) — بصلاحيات المدير لا بمفتاح الخدمة.
 */
export async function transferStudents(fromTeacher: string, formData: FormData): Promise<{ error?: string; moved?: number }> {
  await schoolAdmin();
  const to = String(formData.get("to") ?? "");
  const ids = formData.getAll("students").map(String).filter(Boolean);
  if (!to) return { error: "اختر المعلم الذي سيُنقل إليه الطلاب." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("transfer_students", { p_from: fromTeacher, p_to: to, p_students: ids.length ? ids : null });
  if (error) {
    if (/function .*transfer_students|schema cache/i.test(error.message)) return { error: "نقل الطلاب يتطلب تحديث قاعدة البيانات (0006) أولًا." };
    if (error.message.includes("target_teacher_unavailable")) return { error: "المعلم المختار موقوف أو ليس في مدرستك." };
    return { error: "تعذّر نقل الطلاب الآن، حاول مرة أخرى." };
  }
  return { moved: data as number };
}
