import { randomInt } from "node:crypto";

/** دون الأحرف المربكة: 0/O و 1/l/I (PLAN-ACCOUNTS 1.1). */
const LOWER = "abcdefghijkmnpqrstuvwxyz";
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const ALL = LOWER + UPPER + DIGITS;

/**
 * كلمة مرور عشوائية (12 خانة افتراضيًا) بمولّد تشفيري، تضمن حرفًا صغيرًا وكبيرًا ورقمًا.
 * تُعرض مرة واحدة فقط، ولا تُخزَّن ولا تُسجَّل.
 */
export function generatePassword(length = 12): string {
  const pick = (set: string) => set[randomInt(set.length)];
  const chars = [pick(LOWER), pick(UPPER), pick(DIGITS)];
  while (chars.length < length) chars.push(pick(ALL));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

/** سياسة كلمة المرور التي يختارها المستخدم بنفسه عند التغيير. */
export function passwordProblem(pw: string): string | null {
  if (pw.length < 10) return "كلمة المرور 10 خانات على الأقل";
  if (pw.length > 72) return "كلمة المرور طويلة جدًا";
  if (!/[a-zA-Z؀-ۿ]/.test(pw) || !/\d/.test(pw)) return "استخدم أحرفًا وأرقامًا معًا";
  return null;
}
