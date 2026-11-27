import { z } from "zod";

/** مخطط التقرير اليومي (القسم 7.1) — يُتحقق به من مخرج الذكاء ومن تعديل المعلم. */
export const reportSchema = z.object({
  greeting: z.string().trim().min(1).max(400).describe("افتتاحية إيجابية حقيقية من كتابة المعلم"),
  learned: z.string().trim().min(1).max(600).describe("ماذا تعلّم اليوم بلغة بسيطة"),
  behavior: z.string().trim().min(1).max(600).describe("لمحة لطيفة عن السلوك دون إخفاء الصعب"),
  highlight: z.string().trim().max(400).nullable().describe("التميز اليوم، أو null إن لم يذكره المعلم"),
  teacher_message: z.string().trim().max(500).nullable().describe("رسالة المعلم للأهل، أو null"),
  activity: z.object({
    title: z.string().trim().min(1).max(120),
    why: z.string().trim().min(1).max(300).describe("الهدف من النشاط ببساطة"),
    steps: z.array(z.string().trim().min(1).max(200)).min(3).max(5).describe("من 3 إلى 5 خطوات، كل خطوة جملة واحدة تبدأ بفعل"),
    materials: z.array(z.string().trim().min(1).max(80)).max(8).describe("الأدوات المطلوبة، أو قائمة فارغة"),
    duration_minutes: z.number().int().min(1).max(240).nullable(),
    tip: z.string().trim().min(1).max(300).describe("نصيحة عملية قصيرة لتنفيذ النشاط"),
  }),
  encouragement: z.string().trim().min(1).max(300).describe("جملة تشجيع للأهل"),
});

export type ReportOutput = z.infer<typeof reportSchema>;

/** تعديل المعلم: نفس المخطط مع مرونة في عدد الخطوات. */
export const reportEditSchema = reportSchema.extend({
  activity: reportSchema.shape.activity.extend({
    steps: z.array(z.string().trim().min(1).max(200)).min(1, "أضف خطوة واحدة على الأقل").max(8),
  }),
});

/** مخطط مخرج تحليل الأنماط (القسم 7.3). الأدلة ≥ 3 إلزامية ويُعاد التحقق منها برمجيًا. */
export const patternsSchema = z.object({
  patterns: z
    .array(
      z.object({
        existing_id: z.string().nullable().describe("معرّف نمط موجود إن كان هذا دليلًا جديدًا عليه، وإلا null"),
        category: z.enum(["behavior", "strength", "learning", "home_engagement"]),
        title: z.string().trim().min(3).max(90).describe("جملة قصيرة إيجابية أو محايدة"),
        description: z.string().trim().min(10).max(400),
        evidence: z
          .array(z.object({ date: z.string().describe("تاريخ السجل YYYY-MM-DD كما في المدخل"), quote: z.string().trim().min(3).max(160) }))
          .min(1) // ≥ 3 أدلة صالحة تُفرض برمجيًا لكل نمط (لا نُسقط الرد كله بسبب نمط واحد)
          .max(25)
          .describe("3 أدلة على الأقل"),
        confidence: z.number().min(0).max(1),
        trend: z.enum(["improving", "stable", "declining"]).nullable(),
        suggestion_for_teacher: z.string().trim().max(300),
      }),
    )
    .max(5),
});

export type PatternsOutput = z.infer<typeof patternsSchema>;
