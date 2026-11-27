import { z } from "zod";

const email = z.email("أدخل بريدًا إلكترونيًا صحيحًا").trim().toLowerCase();

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "أدخل كلمة المرور"),
});

export const signupSchema = z.object({
  full_name: z.string().trim().min(2, "أدخل اسمك").max(80),
  email,
  password: z.string().min(8, "كلمة المرور 8 أحرف على الأقل").max(72),
  role: z.enum(["teacher", "parent"], "اختر دورك"),
});

export const joinSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{6}$/, "رمز الدعوة 6 أحرف أو أرقام"),
  relation: z.enum(["أب", "أم", "أخرى"]).optional(),
});

/** أول رسالة خطأ لكل حقل، بصيغة مناسبة لعرضها تحت الحقول. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}
