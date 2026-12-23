import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AGENT_DEMO } from "./demo-accounts";
import { skillDemoMode } from "./enabled";
import { dueTrigger, startRun, STATE_COLUMNS, type DueTrigger, type PlanRow, type RunRow } from "./service";

export type ScanItem = { skill: string; due: DueTrigger; result: "ran" | "already_done" | "failed" };
export type ScanResult = { checked: number; due: number; ran: number; left: number; items: ScanItem[] };
type SkillRow = { id: string; teacher: { id: string; is_active: boolean; school: { is_active: boolean } | null } };

const PAGE = 500;
const PARALLEL = 3;

/**
 * الفحص المجدول: يجد ما حان موعده (أسرة لم ترد، مراجعة، تجربة انتهت مدتها، إجابة لم تُعالَج) ويشغّل الوكيل لكل حالة.
 * onlyTeacher يحصره في طلاب معلمة واحدة (زر العرض). التكرار آمن: مفتاح الحدث نفسه لا يعمل مرتين.
 */
export async function runScheduledScan(admin: SupabaseClient, options: { onlyTeacher?: string; budgetMs?: number } = {}): Promise<ScanResult> {
  const deadline = Date.now() + (options.budgetMs ?? 240_000);
  const queue: { skill: string; teacher: string; due: { trigger: DueTrigger; key: string } }[] = [];
  let checked = 0;
  for (let from = 0; ; from += PAGE) {
    let query = admin.from("student_skills").select("id, student:students!inner(teacher_id, teacher:profiles!students_teacher_id_fkey!inner(id, is_active, school:schools(is_active)))").eq("is_active", true);
    // نسخة العرض تفحص مدرسة العرض وحدها
    if (skillDemoMode()) query = query.eq("student.school_id", AGENT_DEMO.school.id);
    if (options.onlyTeacher) query = query.eq("student.teacher_id", options.onlyTeacher);
    const { data, error } = await query.order("id").range(from, from + PAGE - 1);
    if (error) throw new Error("db " + error.code);
    // معلمة أو مدرسة موقوفة: لا يعمل الوكيل لطلابها
    const skills = (data as unknown as { id: string; student: { teacher: SkillRow["teacher"] } }[])
      .map(s => ({ id: s.id, teacher: s.student.teacher })).filter(s => s.teacher.is_active && s.teacher.school?.is_active !== false);
    checked += skills.length;
    for (let i = 0; i < skills.length; i += 50) {
      const part = skills.slice(i, i + 50);
      // آخر الأحداث لكل مهارة في استعلامين مضمّنين، بحد لكل مهارة لا للمجموع
      const rows = await admin.from("student_skills").select(`id, runs:agent_runs(${STATE_COLUMNS.run}), plans:intervention_plans(${STATE_COLUMNS.plan})`).in("id", part.map(s => s.id))
        .order("created_at", { referencedTable: "agent_runs", ascending: false }).limit(20, { referencedTable: "agent_runs" })
        .order("created_at", { referencedTable: "intervention_plans", ascending: false }).limit(10, { referencedTable: "intervention_plans" });
      if (rows.error) throw new Error("db " + rows.error.code);
      for (const row of rows.data as unknown as { id: string; runs: RunRow[]; plans: PlanRow[] }[]) {
        const due = dueTrigger(row.plans, row.runs);
        if (due) queue.push({ skill: row.id, teacher: part.find(s => s.id === row.id)!.teacher.id, due });
      }
    }
    if ((data ?? []).length < PAGE) break;
  }

  const total = queue.length, items: ScanItem[] = [];
  const worker = async () => {
    // أطول تشغيل نحو 21 ث، فلا نبدأ ما لا يكتمل قبل نهاية المهلة
    while (queue.length && Date.now() < deadline - 25_000) {
      const { skill, teacher, due } = queue.shift()!;
      try {
        const run = await startRun(admin, admin, { id: teacher }, skill, due.trigger, due.key, { scheduled: true });
        await run.execute?.();
        const { data } = run.runId ? await admin.from("agent_runs").select("status").eq("id", run.runId).maybeSingle<{ status: string }>() : { data: null };
        items.push({ skill, due: due.trigger, result: !run.execute ? "already_done" : data?.status === "failed" ? "failed" : "ran" });
      } catch (error) {
        console.error("[agent] scheduled run failed", (error as Error)?.name);
        items.push({ skill, due: due.trigger, result: "failed" });
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  return { checked, due: total, ran: items.filter(i => i.result === "ran").length, left: queue.length, items };
}
