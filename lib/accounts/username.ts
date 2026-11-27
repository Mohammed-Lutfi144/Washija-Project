import { z } from "zod";

/**
 * الدخول باسم المستخدم (PLAN-ACCOUNTS 1.1): Supabase يتطلب بريدًا، فنشتق بريدًا داخليًا اصطناعيًا
 * لا يراه المستخدم ولا يُرسل إليه شيء. النطاق محجوز (.example) فلا يمكن أن يكون بريدًا حقيقيًا.
 */
export const AUTH_EMAIL_DOMAIN = "washijah-users.example";

/** أحرف إنجليزية صغيرة وأرقام و . و _ ، من 4 إلى 24 خانة (يطابق قيد القاعدة في 0004). */
export const USERNAME_RE = /^[a-z0-9._]{4,24}$/;

export const normalizeUsername = (u: string) => u.trim().toLowerCase();

export const usernameSchema = z
  .string()
  .transform(normalizeUsername)
  .pipe(z.string().regex(USERNAME_RE, "اسم المستخدم: 4 إلى 24 من الأحرف الإنجليزية الصغيرة والأرقام و . و _"));

export function usernameToEmail(username: string): string {
  const u = normalizeUsername(username);
  if (!USERNAME_RE.test(u)) throw new Error("invalid_username");
  return `${u}@${AUTH_EMAIL_DOMAIN}`;
}
