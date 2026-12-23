"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { agentAllowed, skillAgentEnabled } from "@/lib/agent/enabled";
import { allow } from "@/lib/agent/limits";
import { requireRole } from "@/lib/auth";
import { catalogSkill } from "@/lib/skills/catalog";
import { createClient } from "@/lib/supabase/server";

const place = z.string().trim().max(80).optional();
const Input = z.object({
  studentId: z.uuid(), goal: z.int().min(50).max(100), schoolPlace: place, homePlace: place,
  skill: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("catalog"), key: z.string().max(64) }),
    // key: مهارة مخصصة قائمة يُعدَّل هدفها فقط
    z.object({ kind: z.literal("custom"), key: z.string().regex(/^custom_[a-f0-9]{8}$/).optional(), name: z.string().trim().min(3).max(80), definition: z.string().trim().min(10).max(400) }),
  ]),
});
export type AssignResult = { ok: true } | { ok: false; code: "off" | "limited" | "invalid" | "failed" | "stale" | "openPlan" };

/** تتحقق القاعدة داخل assign_skill أن الطالب من طلاب المعلمة. نص مهارات القائمة يأتي من الخادم لا من المتصفح. */
export async function assignSkill(input: z.input<typeof Input>): Promise<AssignResult> {
  if (!skillAgentEnabled()) return { ok: false, code: "off" };
  const profile = await requireRole("teacher");
  if (!agentAllowed(profile)) return { ok: false, code: "off" };
  if (!allow(profile.id, "action")) return { ok: false, code: "limited" };
  const parsed = Input.safeParse(input);
  if (!parsed.success) return { ok: false, code: "invalid" };
  const { studentId, goal, schoolPlace, homePlace, skill } = parsed.data;
  const known = skill.kind === "catalog" ? catalogSkill(skill.key) : null;
  if (skill.kind === "catalog" && !known) return { ok: false, code: "invalid" };
  const text = skill.kind === "custom"
    ? { p_key: skill.key ?? "custom_" + randomBytes(4).toString("hex"), p_name: skill.name, p_definition: skill.definition }
    : { p_key: known!.key, p_name: known!.name.ar, p_definition: known!.definition.ar };
  const { error } = await (await createClient()).rpc("assign_skill", { p_student: studentId, ...text, p_goal: goal, p_school_place: schoolPlace ?? null, p_home_place: homePlace ?? null });
  if (error) return { ok: false, code: error.message === "open_plan" ? "openPlan" : error.code === "42501" ? "stale" : error.code === "23514" ? "invalid" : "failed" };
  revalidatePath("/teacher/agent", "layout");
  revalidatePath("/parent/skill");
  return { ok: true };
}
