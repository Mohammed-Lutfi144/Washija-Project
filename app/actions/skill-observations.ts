"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { skillAgentEnabled } from "@/lib/agent/enabled";
import { allow } from "@/lib/agent/limits";
import { triggerAgent } from "@/lib/agent/trigger";
import { requireRole } from "@/lib/auth";
import { SkillObservation } from "@/lib/contracts/agent";
import { todayISO } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

const submission = SkillObservation.safeExtend({
  studentSkillId: z.uuid(),
  requestId: z.uuid(),
});

const invalid = { ok: false, code: "invalid", message: "تحقّق من الأعداد وسياق النشاط ونوع التلميح." } as const;
const failed = { ok: false, code: "failed", message: "تعذّر حفظ الملاحظة. احتفظنا بالمدخلات، حاول مرة أخرى." } as const;

export async function saveSkillObservation(input: unknown) {
  if (!skillAgentEnabled()) return { ok: false, code: "off", message: "تسجيل المهارات غير متاح حاليًا." } as const;
  // Keep Next.js authentication redirects outside the database error handler.
  const profile = await requireRole(["teacher", "parent"]);
  if (!allow(profile.id, "action")) return { ok: false, code: "limited", message: "طلبات كثيرة خلال دقيقة." } as const;
  const environment = profile.role === "teacher" ? "school" : "home";
  if (!input || typeof input !== "object" || Array.isArray(input) || "environment" in input) return invalid;

  const parsed = submission.safeParse({ ...input, environment });
  if (!parsed.success) return invalid;
  const value = parsed.data;
  const row = {
    student_skill_id: value.studentSkillId,
    observer_id: profile.id,
    request_id: value.requestId,
    environment,
    status: value.status,
    opportunities: value.opportunities,
    independent: value.independent,
    prompted: value.prompted,
    prompt_type: value.promptType,
    context: value.context,
    note: value.note?.trim() || null,
  };

  let studentId: string, started: boolean;
  try {
    const db = await createClient();
    // RLS checks current assignment and school on both the read and the insert.
    const skill = await db.from("student_skills").select("student_id")
      .eq("id", value.studentSkillId).eq("is_active", true).maybeSingle<{ student_id: string }>();
    if (skill.error) return failed;
    if (!skill.data) return { ok: false, code: "off", message: "هذه المهارة غير متاحة للتسجيل." } as const;
    studentId = skill.data.student_id;

    const { error } = await db.from("skill_observations").insert({ ...row, observed_on: todayISO() });
    if (error) {
      if (error.code !== "23505") return failed;
      // A competing insert can win the unique key. Accept only an identical replay.
      const previous = await db.from("skill_observations").select(Object.keys(row).join(","))
        .eq("observer_id", profile.id).eq("request_id", value.requestId)
        .maybeSingle<Record<string, unknown>>();
      const saved = previous.data;
      if (previous.error || !saved) return failed;
      if (!Object.entries(row).every(([key, v]) => saved[key] === v)) {
        return { ok: false, conflict: true, code: "conflict", message: "حُفظ طلب سابق ببيانات مختلفة. راجع المدخلات قبل حفظ ملاحظة جديدة." } as const;
      }
    }
    // الحدث نفسه: معرّف الطلب يمنع تشغيل الوكيل مرتين لملاحظة واحدة
    ({ started } = await triggerAgent(db, profile, value.studentSkillId, "observation", value.requestId));
  } catch {
    return failed;
  }

  revalidatePath(environment === "school" ? `/teacher/agent/${studentId}` : "/parent/skill");
  if (!started) return { ok: false, code: "agentIdle", message: "حُفظت الملاحظة، لكن الوكيل لم يبدأ العمل." } as const;
  return { ok: true, code: "saved", message: "تم حفظ الملاحظة." } as const;
}
