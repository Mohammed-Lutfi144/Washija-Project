import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Role = "teacher" | "parent";
export type Profile = { id: string; role: Role; full_name: string };

export const homeFor = (role: Role) => (role === "teacher" ? "/teacher" : "/parent");

/**
 * الملف الشخصي للمستخدم الحالي من قاعدة البيانات (المصدر الموثوق للدور).
 * مُخزَّن لمدة الطلب الواحد فقط.
 */
export const getProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims.sub;
  if (!uid) return null;

  const { data } = await supabase.from("profiles").select("id, role, full_name").eq("id", uid).single();
  return (data as Profile | null) ?? null;
});

/** يتأكد أن المستخدم مسجّل وبالدور المطلوب، وإلا يعيد توجيهه. */
export async function requireRole(role: Role): Promise<Profile> {
  const profile = await getProfile();
  if (!profile) redirect("/login");
  if (profile.role !== role) redirect(homeFor(profile.role));
  return profile;
}
