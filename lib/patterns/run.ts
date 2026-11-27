import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { analyzeAllScopes, type ScopeResult } from "./analyze";
import { runRulesForStudent } from "./rules";

/**
 * «حلّل الآن» للمعلم: يتحقق أولًا (بصلاحياته عبر RLS) أن الطالب من طلابه،
 * ثم يشغّل القواعد والمستويات الثلاثة بعميل الخدمة.
 */
export async function analyzeNowForTeacher(studentId: string): Promise<{ ok: true; results: ScopeResult[]; alerts: number } | { ok: false; error: "not_found" }> {
  const supabase = await createClient();
  const { data: own } = await supabase.from("students").select("id").eq("id", studentId).maybeSingle();
  if (!own) return { ok: false, error: "not_found" };

  const admin = createAdminClient();
  const fired = await runRulesForStudent(admin, studentId);
  const results = await analyzeAllScopes(admin, studentId);
  return { ok: true, results, alerts: fired.length };
}
