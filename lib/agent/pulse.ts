import type { PlanRow, RunRow } from "./service";

export type FamilyQuestion = { id: string; question: { ar: string; en: string }; answer: string | null; answer_note: string | null; source: string; created_at: string };
/** بصمة ما يراه الطرف. تغيّرها يعني أن الصفحة المفتوحة قديمة. */
export const versionOf = (run: Pick<RunRow, "id" | "status"> | null | undefined, plan: Pick<PlanRow, "id" | "status" | "version"> | null | undefined, q?: Pick<FamilyQuestion, "id" | "answer"> | null) =>
  [run?.id, run?.status, plan?.id, plan?.status, plan?.version, q?.id, q?.answer].map(x => x ?? "-").join(":");
