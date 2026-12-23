import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { agentAllowed, skillAgentEnabled } from "@/lib/agent/enabled";
import { allow } from "@/lib/agent/limits";
import { versionOf, type FamilyQuestion } from "@/lib/agent/pulse";
import { loadPlans, loadRuns } from "@/lib/agent/service";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** GET /api/agent/pulse?skill= — نبض خفيف للصفحة المفتوحة. RLS تحدد ما يعود: الأسرة لا تصلها خطوات الوكيل. */
export async function GET(request: NextRequest) {
  const headers = { "Cache-Control": "no-store" };
  if (!skillAgentEnabled()) return NextResponse.json({ error: "off" }, { status: 404, headers });
  const profile = await getProfile();
  if (!profile?.active) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers });
  if (!agentAllowed(profile)) return NextResponse.json({ error: "off" }, { status: 404, headers });
  const skill = request.nextUrl.searchParams.get("skill");
  if (!z.uuid().safeParse(skill).success) return NextResponse.json({ error: "invalid" }, { status: 400, headers });
  if (!allow(profile.id, "pulse")) return NextResponse.json({ error: "limited" }, { status: 429, headers });
  try {
    const db = await createClient();
    const parent = profile.role === "parent";
    const [plans, runs, question] = await Promise.all([
      loadPlans(db, skill!), loadRuns(db, skill!, 1), parent ? db.rpc("skill_question", { p_skill: skill }) : null,
    ]);
    const run = runs[0] ?? null;
    const q = (question?.data as FamilyQuestion[] | undefined)?.[0];
    // الملاحظة النصية والدليل لا يلزمان النبض
    const slim = run && { id: run.id, trigger: run.trigger, due: run.due, status: run.status, source: run.source, steps: run.steps, metrics: run.metrics, created_at: run.created_at };
    return NextResponse.json({ v: versionOf(run, plans[0], q), run: slim }, { headers });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers });
  }
}
