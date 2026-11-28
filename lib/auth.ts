import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AUTH_CTX_HEADER, PROFILE_COLUMNS, rowIsActive, verifyAuthContext, type ProfileRow, type Role } from "@/lib/auth-context";
import { perfLog } from "@/lib/perf";
import { createClient } from "@/lib/supabase/server";

export { PROFILE_COLUMNS, type ProfileRow, type Role };

export type Profile = {
  id: string;
  role: Role;
  full_name: string;
  school_id: string | null;
  username: string | null;
  must_change_password: boolean;
  /** الحساب نشط ومدرسته (إن وُجدت) نشطة */
  active: boolean;
};

const HOME: Record<Role, string> = {
  super_admin: "/admin",
  school_admin: "/school",
  teacher: "/teacher",
  parent: "/parent",
};
export const homeFor = (role: Role) => HOME[role];

/** يحسب «نشط» من الحساب ومدرسته — نفس منطق private.me_active() في القاعدة. */
export function profileFromRow(row: ProfileRow): Profile {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { is_active, schools, ...rest } = row;
  return { ...rest, active: rowIsActive(row) };
}

/**
 * الملف الشخصي للمستخدم الحالي (المصدر الموثوق للدور والحالة)، مُخزَّن لمدة الطلب الواحد فقط.
 * proxy.ts قرأه من القاعدة لهذا الطلب نفسه ومرّره في ترويسة موقّعة (lib/auth-context)؛
 * تُقبل فقط إن طابق توقيعها ومعرّف المستخدم في JWT المتحقق منه، وإلا يُقرأ من القاعدة.
 */
export const getProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const at = Date.now();
  const t0 = performance.now();
  const { data: claims } = await supabase.auth.getClaims();
  perfLog("page", "auth.getClaims", at, performance.now() - t0);
  const uid = claims?.claims.sub;
  if (!uid) return null;

  const fromProxy = verifyAuthContext((await headers()).get(AUTH_CTX_HEADER), uid);
  if (fromProxy) return profileFromRow(fromProxy);

  const { data } = await supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", uid).maybeSingle<ProfileRow>();
  return data ? profileFromRow(data) : null;
});

/**
 * يتأكد أن المستخدم مسجّل، نشط، أنهى تغيير كلمة المرور الإجباري، وبالدور المطلوب؛ وإلا يعيد توجيهه.
 * (proxy.ts يفحص الأمر نفسه في كل طلب؛ هذا فحص ثانٍ على الخادم.)
 */
export async function requireRole(role: Role | Role[]): Promise<Profile> {
  const profile = await getProfile();
  if (!profile) redirect(role === "parent" ? "/parent-access" : "/login");
  if (!profile.active) redirect("/login?error=inactive");
  if (profile.must_change_password) redirect("/change-password");
  const allowed = Array.isArray(role) ? role : [role];
  if (!allowed.includes(profile.role)) redirect(homeFor(profile.role));
  return profile;
}
