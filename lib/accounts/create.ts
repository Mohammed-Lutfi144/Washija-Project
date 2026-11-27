import type { SupabaseClient } from "@supabase/supabase-js";

export type NewAccount = {
  email: string;
  password: string;
  role: "super_admin" | "school_admin" | "teacher" | "parent";
  full_name: string;
  school_id: string | null;
  username?: string | null;
  must_change_password?: boolean;
  created_by?: string | null;
};

/**
 * ينشئ حسابًا من الخادم (مفتاح الخدمة فقط) مع ملفه الشخصي صراحةً.
 * Supabase يكتب app_metadata بعد إدراج المستخدم (تحديث لاحق)، فلا يرى مشغّل الإدراج الدور؛
 * لذلك يُنشأ الملف هنا مباشرة، وإن فشل يُحذف الحساب (لا بقايا).
 */
export async function createAccount(admin: SupabaseClient, a: NewAccount): Promise<string> {
  const meta = {
    role: a.role,
    full_name: a.full_name,
    school_id: a.school_id,
    username: a.username ?? null,
    must_change_password: a.must_change_password ?? false,
    created_by: a.created_by ?? null,
  };
  const { data, error } = await admin.auth.admin.createUser({
    email: a.email,
    password: a.password,
    email_confirm: true,
    app_metadata: meta,
  });
  if (error || !data.user) throw new Error(`create_user_failed: ${error?.message ?? "unknown"}`);

  const { error: pErr } = await admin.from("profiles").upsert({ id: data.user.id, ...meta }, { onConflict: "id" });
  if (pErr) {
    await admin.auth.admin.deleteUser(data.user.id);
    throw new Error(`create_profile_failed: ${pErr.message}`);
  }
  return data.user.id;
}
