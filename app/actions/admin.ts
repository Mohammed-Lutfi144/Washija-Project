"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { createAccount } from "@/lib/accounts/create";
import { generatePassword } from "@/lib/accounts/password";
import { usernameSchema, usernameToEmail } from "@/lib/accounts/username";
import { logAudit } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { fieldErrors } from "@/lib/validation";

/** بيانات الدخول تُعاد مرة واحدة إلى الشاشة فقط: لا تُخزَّن ولا تُسجَّل ولا توضع في رابط. */
export type Credentials = {
  loginUrl: string;
  username: string;
  password: string;
  fullName: string;
  schoolName: string;
  /** وصف الحساب في رسالة المشاركة؛ الافتراضي «لإدارة {المدرسة}» */
  purpose?: string;
};

export type CreateState =
  | { ok: true; schoolId: string; credentials: Credentials }
  | { ok?: false; error?: string; fields?: Record<string, string> }
  | null;

async function loginUrl(): Promise<string> {
  const base = process.env.NEXT_PUBLIC_APP_URL || (await headers()).get("origin") || "";
  return `${base.replace(/\/$/, "")}/login`;
}

/** كل عملية إدارية تبدأ بهذا الفحص على الخادم (PLAN-ACCOUNTS 7). */
async function superAdmin() {
  const me = await requireRole("super_admin");
  return { me, admin: createAdminClient() };
}

async function usernameTaken(admin: ReturnType<typeof createAdminClient>, username: string) {
  const { count } = await admin.from("profiles").select("id", { count: "exact", head: true }).eq("username", username);
  return (count ?? 0) > 0;
}

const schoolSchema = z.object({
  name: z.string().trim().min(2, "أدخل اسم المدرسة").max(120),
  city: z.string().trim().max(60).optional().transform((v) => v || null),
  admin_name: z.string().trim().min(2, "أدخل اسم مدير المدرسة").max(80),
  username: usernameSchema,
});

/**
 * إنشاء مدرسة + حساب مديرها في عملية واحدة: إن فشل إنشاء الحساب تُحذف المدرسة (لا بقايا).
 */
export async function createSchoolWithAdmin(_: CreateState, formData: FormData): Promise<CreateState> {
  const { me, admin } = await superAdmin();
  const parsed = schoolSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "راجع الحقول المحددة.", fields: fieldErrors(parsed.error) };
  const v = parsed.data;

  if (await usernameTaken(admin, v.username)) {
    return { error: "راجع الحقول المحددة.", fields: { username: "اسم المستخدم مستخدم من قبل، عدّله قليلًا." } };
  }

  const { data: school, error: sErr } = await admin.from("schools").insert({ name: v.name, city: v.city }).select("id").single();
  if (sErr || !school) return { error: "تعذّر إنشاء المدرسة الآن، حاول مرة أخرى." };

  const password = generatePassword();
  let userId: string;
  try {
    userId = await createAccount(admin, {
      email: usernameToEmail(v.username),
      password,
      role: "school_admin",
      full_name: v.admin_name,
      school_id: school.id,
      username: v.username,
      must_change_password: true,
      created_by: me.id,
    });
  } catch (e) {
    // تراجع كامل: لا مدرسة بلا مدير
    await admin.from("schools").delete().eq("id", school.id);
    const taken = e instanceof Error && /already|registered|exists/i.test(e.message);
    return taken
      ? { error: "راجع الحقول المحددة.", fields: { username: "اسم المستخدم مستخدم من قبل، عدّله قليلًا." } }
      : { error: "تعذّر إنشاء حساب المدير، فلم تُنشأ المدرسة. حاول مرة أخرى." };
  }

  await logAudit(admin, { actor_id: me.id, school_id: school.id, action: "school.create", target_type: "school", target_id: school.id, meta: { name: v.name } });
  await logAudit(admin, { actor_id: me.id, school_id: school.id, action: "user.create", target_type: "profile", target_id: userId, meta: { role: "school_admin", username: v.username } });

  return { ok: true, schoolId: school.id, credentials: { loginUrl: await loginUrl(), username: v.username, password, fullName: v.admin_name, schoolName: v.name } };
}

const adminSchema = z.object({
  admin_name: z.string().trim().min(2, "أدخل الاسم").max(80),
  username: usernameSchema,
});

/** إضافة مدير آخر لمدرسة موجودة. */
export async function addSchoolAdmin(schoolId: string, _: CreateState, formData: FormData): Promise<CreateState> {
  const { me, admin } = await superAdmin();
  const parsed = adminSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "راجع الحقول المحددة.", fields: fieldErrors(parsed.error) };
  const { data: school } = await admin.from("schools").select("id, name").eq("id", schoolId).maybeSingle();
  if (!school) return { error: "لم نجد هذه المدرسة." };
  if (await usernameTaken(admin, parsed.data.username)) {
    return { error: "راجع الحقول المحددة.", fields: { username: "اسم المستخدم مستخدم من قبل، عدّله قليلًا." } };
  }

  const password = generatePassword();
  let userId: string;
  try {
    userId = await createAccount(admin, {
      email: usernameToEmail(parsed.data.username),
      password,
      role: "school_admin",
      full_name: parsed.data.admin_name,
      school_id: school.id,
      username: parsed.data.username,
      must_change_password: true,
      created_by: me.id,
    });
  } catch {
    return { error: "تعذّر إنشاء الحساب الآن، حاول مرة أخرى." };
  }
  await logAudit(admin, { actor_id: me.id, school_id: school.id, action: "user.create", target_type: "profile", target_id: userId, meta: { role: "school_admin", username: parsed.data.username } });
  return { ok: true, schoolId: school.id, credentials: { loginUrl: await loginUrl(), username: parsed.data.username, password, fullName: parsed.data.admin_name, schoolName: school.name } };
}

export type ResetState = { ok: true; credentials: Credentials } | { ok: false; error: string } | null;

/** المشرف الأعلى يعيد تعيين كلمة مرور مديري المدارس فقط؛ كلمة جديدة تظهر مرة واحدة، وتغييرها إلزامي عند الدخول. */
export async function resetAdminPassword(userId: string): Promise<ResetState> {
  const { me, admin } = await superAdmin();
  const { data: target } = await admin.from("profiles").select("id, role, username, full_name, school_id, schools(name)").eq("id", userId).maybeSingle();
  if (!target || target.role !== "school_admin" || !target.username) return { ok: false, error: "لا يمكن إعادة تعيين كلمة مرور هذا الحساب من هنا." };

  const password = generatePassword();
  const { error } = await admin.auth.admin.updateUserById(userId, { password });
  if (error) return { ok: false, error: "تعذّرت إعادة التعيين الآن، حاول مرة أخرى." };
  await admin.from("profiles").update({ must_change_password: true }).eq("id", userId);
  await logAudit(admin, { actor_id: me.id, school_id: target.school_id, action: "password.reset", target_type: "profile", target_id: userId, meta: { username: target.username } });
  const schoolName = (target.schools as unknown as { name: string } | null)?.name ?? "";
  return { ok: true, credentials: { loginUrl: await loginUrl(), username: target.username, password, fullName: target.full_name, schoolName } };
}

/** إيقاف/تفعيل حساب مدير مدرسة (الإيقاف يمنع الدخول فورًا عبر proxy وRLS). */
export async function setAdminActive(userId: string, active: boolean): Promise<{ error?: string }> {
  const { me, admin } = await superAdmin();
  const { data: target } = await admin.from("profiles").select("role, school_id, username").eq("id", userId).maybeSingle();
  if (!target || target.role !== "school_admin") return { error: "لا يمكن تغيير حالة هذا الحساب من هنا." };
  const { error } = await admin.from("profiles").update({ is_active: active }).eq("id", userId);
  if (error) return { error: "تعذّر الحفظ الآن." };
  await logAudit(admin, { actor_id: me.id, school_id: target.school_id, action: active ? "user.activate" : "user.deactivate", target_type: "profile", target_id: userId, meta: { username: target.username } });
  return {};
}

/** إيقاف/تفعيل مدرسة كاملة: يمنع دخول كل حساباتها فورًا (proxy وRLS يفحصان حالة المدرسة في كل طلب). */
export async function setSchoolActive(schoolId: string, active: boolean): Promise<{ error?: string }> {
  const { me, admin } = await superAdmin();
  const { data: school, error } = await admin.from("schools").update({ is_active: active }).eq("id", schoolId).select("name").maybeSingle();
  if (error || !school) return { error: "تعذّر الحفظ الآن." };
  await logAudit(admin, { actor_id: me.id, school_id: schoolId, action: active ? "school.activate" : "school.deactivate", target_type: "school", target_id: schoolId, meta: { name: school.name } });
  return {};
}
