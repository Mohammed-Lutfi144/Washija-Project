import { z } from "zod";

const text = z.string().trim().min(1);
const count = z.int().nonnegative();
const rate = z.number().min(0).max(100);
const link = { studentSkillId: text };

export const SkillDefinition = z.strictObject({ id: text, name: text, definition: text });
export const StudentSkill = z.strictObject({ id: text, studentId: text, skill: SkillDefinition });
export const ObservationStatus = z.enum(["observed", "no_opportunity", "unobserved"]);
export const ObservationEnvironment = z.enum(["school", "home"]);
export const PromptType = z.enum(["verbal", "gesture", "model", "other"]);
export const PerformanceCounts = z.strictObject({
  opportunities: count, independent: count, prompted: count,
}).refine(c => c.independent + c.prompted <= c.opportunities, "مجموع النجاحات يتجاوز عدد الفرص");

export const SkillObservation = PerformanceCounts.safeExtend({
  ...link, environment: ObservationEnvironment, status: ObservationStatus,
  promptType: PromptType.nullable(), context: text, note: z.string().max(500).optional(),
}).refine(o => (o.status === "observed") === (o.opportunities > 0))
  .refine(o => (o.prompted > 0) === (o.promptType !== null));

export function independence(c: z.infer<typeof PerformanceCounts> | null) {
  return c?.opportunities ? (100 * c.independent) / c.opportunities : null;
}

export const SkillMetrics = PerformanceCounts.safeExtend({
  environment: ObservationEnvironment, independenceRate: rate.nullable(),
}).refine(m => m.independenceRate === independence(m));

export const GeneralizationGap = z.strictObject({
  school: rate.nullable(), home: rate.nullable(),
  points: z.number().min(-100).max(100).nullable(),
  direction: z.enum(["school", "home", "equal", "unknown"]),
  available: z.boolean(),
}).refine(({ school, home, points, direction, available }) => {
  if (school === null || home === null) return !available && points === null && direction === "unknown";
  return available && points === school - home &&
    direction === (school > home ? "school" : school < home ? "home" : "equal");
});

export const ProgressForecast = z.strictObject({ environment: ObservationEnvironment, expectedRate: rate, basis: text });
export const SkillAnalysis = z.strictObject({ ...link, gap: GeneralizationGap, forecast: ProgressForecast.nullable() });
export const AgentQuestion = z.strictObject({ ...link, audience: z.enum(["teacher", "parent"]), question: text, answer: text.optional() });
export const AgentRecommendation = z.strictObject({ ...link, action: text, rationale: text });
export const InterventionStatus = z.enum(["draft", "teacher_approved", "family_accepted", "active", "rejected", "revision_requested", "completed"]);
export const InterventionPlan = z.strictObject({
  ...link, id: text, recommendation: AgentRecommendation, status: InterventionStatus, reviewDate: z.iso.date(),
}).refine(p => p.studentSkillId === p.recommendation.studentSkillId);
export const AgentRun = z.strictObject({
  ...link, id: text, source: z.enum(["mock", "gemini"]), analysis: SkillAnalysis, question: AgentQuestion.optional(),
}).refine(r => [r.analysis, r.question].every(item => !item || item.studentSkillId === r.studentSkillId));

export type StudentSkill = z.infer<typeof StudentSkill>;
export type SkillDefinition = z.infer<typeof SkillDefinition>;
export type SkillObservation = z.infer<typeof SkillObservation>;
export type ObservationStatus = z.infer<typeof ObservationStatus>;
export type ObservationEnvironment = z.infer<typeof ObservationEnvironment>;
export type PromptType = z.infer<typeof PromptType>;
export type SkillMetrics = z.infer<typeof SkillMetrics>;
export type SkillAnalysis = z.infer<typeof SkillAnalysis>;
export type GeneralizationGap = z.infer<typeof GeneralizationGap>;
export type ProgressForecast = z.infer<typeof ProgressForecast>;
export type AgentQuestion = z.infer<typeof AgentQuestion>;
export type AgentRecommendation = z.infer<typeof AgentRecommendation>;
export type InterventionPlan = z.infer<typeof InterventionPlan>;
export type InterventionStatus = z.infer<typeof InterventionStatus>;
export type AgentRun = z.infer<typeof AgentRun>;
