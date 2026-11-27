import { NextResponse, type NextRequest } from "next/server";
import type { PatternScope } from "@/lib/ai/prompts/patterns";
import { todayISO } from "@/lib/dates";
import { analyzeScope, dueScopes, SCOPES, type ScopeResult } from "@/lib/patterns/analyze";
import { runRulesForStudent } from "@/lib/patterns/rules";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * المهمة اليومية (Vercel Cron) — محمية بـ CRON_SECRET (يرسله Vercel في ترويسة Authorization).
 * لكل طالب: القواعد الثابتة (ومنها تذكير «لم يُوثَّق اليوم» في أيام الدوام)،
 * ثم المستويات التي استحقت التشغيل حسب pattern_runs والحد الأدنى للبيانات.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const today = todayISO();
  const schoolDay = new Date(`${today}T00:00:00Z`).getUTCDay() <= 4; // الأحد–الخميس

  const [{ data: students }, { data: runs }] = await Promise.all([
    admin.from("students").select("id"),
    admin.from("pattern_runs").select("student_id, scope, ran_at").order("ran_at", { ascending: false }),
  ]);

  const summary: { student_id: string; alerts: number; scopes: ScopeResult[] }[] = [];
  for (const s of students ?? []) {
    const last: Partial<Record<PatternScope, string>> = {};
    for (const scope of SCOPES) last[scope] = runs?.find((r) => r.student_id === s.id && r.scope === scope)?.ran_at;

    const fired = await runRulesForStudent(admin, s.id, { checkUndocumented: schoolDay, today });
    const scopes: ScopeResult[] = [];
    // من الأوسع إلى الأضيق كما في «حلّل الآن»
    for (const scope of dueScopes(today, last).reverse()) scopes.push(await analyzeScope(admin, s.id, scope, today));
    summary.push({ student_id: s.id, alerts: fired.length, scopes });
  }
  return NextResponse.json({ today, students: summary.length, summary });
}
