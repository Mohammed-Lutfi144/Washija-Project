import { z } from "zod";
import { RESPONSE_REASONS } from "@/lib/constants";
import { todayISO } from "@/lib/dates";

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

const isoDate = z.iso.date("أدخل تاريخًا صحيحًا");
/** نص اختياري: الفراغ يصبح null. */
const optionalText = (max = 1000) =>
  z
    .string()
    .trim()
    .max(max, `النص أطول من ${max} حرف`)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null);

/** عدد صحيح اختياري من حقل نموذج: الفراغ يصبح null، والقيمة خارج المدى خطأ واضح. */
const optionalInt = (min: number, max: number, message: string) =>
  z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number(message).int(message).min(min, message).max(max, message).nullable(),
  );

export const studentSchema = z
  .object({
    full_name: z.string().trim().min(2, "أدخل اسم الطالب").max(80),
    birth_date: isoDate,
    gender: z.enum(["male", "female"]).nullable().optional().transform((v) => v ?? null),
    enrollment_date: isoDate,
    need_type: z.string().trim().min(1, "اختر نوع الاحتياج").max(60),
    need_level: optionalText(30),
    communication_mode: optionalText(60),
    iep_goals: z.array(z.string().trim().max(200)).transform((a) => a.filter(Boolean)).pipe(z.array(z.string()).max(15, "15 هدفًا كحد أقصى")),
    strengths: optionalText(),
    interests: optionalText(),
    triggers: optionalText(),
    sensory_notes: optionalText(),
    health_notes: optionalText(),
  })
  .refine((s) => s.birth_date <= todayISO(), {
    message: "تاريخ الميلاد لا يمكن أن يكون في المستقبل",
    path: ["birth_date"],
  })
  .refine((s) => s.enrollment_date >= s.birth_date, {
    message: "تاريخ بدء المتابعة يجب أن يكون بعد الميلاد",
    path: ["enrollment_date"],
  });

export type StudentInput = z.infer<typeof studentSchema>;

export const logSchema = z
  .object({
    learned_today: z.string().trim().min(2, "اكتب ماذا تعلّم اليوم").max(2000),
    behavior_notes: z.string().trim().min(2, "صف سلوكه اليوم").max(2000),
    behavior_score: optionalInt(1, 5, "اختر درجة من 1 إلى 5"),
    strengths_today: optionalText(2000),
    teacher_notes: optionalText(2000),
    activity_title: optionalText(120),
    activity_goal: optionalText(300),
    activity_instructions: optionalText(2000),
    activity_duration: optionalInt(1, 240, "المدة بين 1 و240 دقيقة"),
    youtube_url: optionalText(300),
  })
  .superRefine((v, ctx) => {
    const hasActivity = v.activity_title || v.activity_instructions;
    if (hasActivity && !v.activity_title) ctx.addIssue({ code: "custom", path: ["activity_title"], message: "أدخل عنوان النشاط" });
    if (hasActivity && !v.activity_instructions) ctx.addIssue({ code: "custom", path: ["activity_instructions"], message: "اكتب طريقة التنفيذ" });
  });

export type LogInput = z.infer<typeof logSchema>;

/** أول رسالة خطأ لكل حقل، بصيغة مناسبة لعرضها تحت الحقول. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}

export const responseSchema = z
  .object({
    status: z.enum(["done", "partial", "not_done"], "اختر كيف كان النشاط"),
    reasons: z.array(z.enum(RESPONSE_REASONS)).max(RESPONSE_REASONS.length),
    child_reaction: z.preprocess(
      (v) => (v === "" || v == null ? null : Number(v)),
      z.number().int().min(1).max(5).nullable(),
    ),
    note: z
      .string()
      .trim()
      .max(500, "الملاحظة 500 حرف كحد أقصى")
      .transform((v) => (v === "" ? null : v)),
  })
  .transform((v) => ({
    ...v,
    // الأسباب للجزئي/لم يتم فقط، وتفاعل الطفل لـ«تم» فقط
    reasons: v.status === "done" ? [] : v.reasons,
    child_reaction: v.status === "done" ? v.child_reaction : null,
  }))
  .refine((v) => v.status === "done" || v.reasons.length > 0, { message: "اختر سببًا واحدًا على الأقل", path: ["reasons"] });

export type ResponseInput = z.infer<typeof responseSchema>;
