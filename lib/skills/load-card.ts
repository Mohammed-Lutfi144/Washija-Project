import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { skillAgentEnabled } from "@/lib/agent/enabled";
import type { ObservationEnvironment, ObservationStatus } from "@/lib/contracts/agent";

export type SkillRow = { id: string; student_id: string; skill_key: string; name: string; definition: string; goal_percent: number; school_place: string | null; home_place: string | null };
export type LastObservation = {
  status: ObservationStatus;
  opportunities: number;
  independent: number;
  prompted: number;
  context: string;
  observed_on: string;
};
export type SkillCard =
  | { state: "ready"; skill: SkillRow; last: LastObservation | null }
  | { state: "unassigned" | "error" };

/**
 * الإسناد النشط وآخر ملاحظة لصاحب الجلسة (بلا نصها الحر).
 * db هو عميل المستخدم نفسه، فتطبّق RLS. عند تعطيل الميزة لا يُستعلم عن أي جدول.
 */
export async function loadSkillCard(
  db: SupabaseClient, studentId: string, observerId: string, environment: ObservationEnvironment,
): Promise<SkillCard | null> {
  if (!skillAgentEnabled()) return null;
  const skill = await db.from("student_skills").select("id, student_id, skill_key, name, definition, goal_percent, school_place, home_place")
    .eq("student_id", studentId).eq("is_active", true).maybeSingle<SkillRow>();
  if (skill.error) return { state: "error" };
  if (!skill.data) return { state: "unassigned" };
  const last = await db.from("skill_observations")
    .select("status, opportunities, independent, prompted, context, observed_on")
    .eq("student_skill_id", skill.data.id).eq("observer_id", observerId).eq("environment", environment)
    .eq("simulated", false) // صفوف العرض ليست ملاحظة كتبها صاحب الحساب
    .order("created_at", { ascending: false }).limit(1).maybeSingle<LastObservation>();
  if (last.error) return { state: "error" };
  return { state: "ready", skill: skill.data, last: last.data };
}
