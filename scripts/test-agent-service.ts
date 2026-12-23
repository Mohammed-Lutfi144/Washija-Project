/**
 * خدمة الوكيل على Supabase محلي، دون نموذج (كأن Gemini غير متاح): البديل، التكرار، الحد، العزل، والاستئناف.
 * node --conditions=react-server --import tsx --env-file=.env.local scripts/test-agent-service.ts   (يعيد بيانات العرض أولًا)
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { dueTrigger, loadPlans, loadRuns, MAX_RUNS_PER_MINUTE, skillDemoMode, startRun } from "../lib/agent/service";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
assert(["127.0.0.1", "localhost"].includes(new URL(url).hostname), "Local only");
for (const k of ["SKILL_DEMO_MODE", "SKILL_AGENT_MODEL", "GEMINI_API_KEY_DEV", "VERCEL"]) delete process.env[k];
execFileSync(process.execPath, ["--conditions=react-server", "--import", "tsx", "scripts/skill-demo.ts", "--exact"], { stdio: ["ignore", "ignore", "inherit"] });
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, options);
const as = async (email: string, role: string) => {
  const db = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, options);
  const { data, error } = await db.auth.signInWithPassword({ email, password: process.env.DEMO_PASSWORD! });
  assert.equal(error, null);
  return { db, actor: { id: data.user!.id, role } };
};

async function main() {
  const [teacher, mother, otherTeacher, otherMother] = await Promise.all([
    as("demo.teacher@washijah-users.example", "teacher"), as("parent1@demo.washeeja", "parent"),
    as("other.teacher@washijah-users.example", "teacher"), as("parent2@demo.washeeja", "parent")]);
  const { data: skills } = await admin.from("student_skills").select("id, students!inner(full_name)").eq("students.full_name", "سامي");
  const skill = skills![0].id as string;
  const start = (who: typeof teacher, trigger: Parameters<typeof startRun>[4], key: string) => startRun(who.db, admin, who.actor, skill, trigger, key);

  // العزل: من لا علاقة له بالطفل لا يشغّل الوكيل
  for (const who of [otherTeacher, otherMother]) assert.deepEqual(await start(who, "observation", "x"), { runId: null });

  // حدث واحد متزامن مرتين: تشغيل واحد
  const twin = await Promise.all([start(teacher, "teacher_request", "e1"), start(teacher, "teacher_request", "e1")]);
  assert.equal(twin.filter(r => r.execute).length, 1);
  await twin.find(r => r.execute)!.execute!();
  let [run] = await loadRuns(teacher.db, skill);
  assert.equal(run.status, "question");
  assert.equal(run.source, "fallback"); // لا نموذج: القواعد أكملت
  assert(run.metrics!.total_ms < 5_000);
  assert(!/[ء-ي]/.test(JSON.stringify(run.steps)));
  assert.equal((await start(teacher, "teacher_request", "e1")).execute, undefined);
  assert.deepEqual(await loadRuns(mother.db, skill), []); // الأسرة لا ترى السجل

  // أسرة لا ترد: تُستحق المتابعة بعد ثلاثة أيام
  assert.equal(dueTrigger(await loadPlans(teacher.db, skill), await loadRuns(teacher.db, skill)), null);
  await admin.from("agent_runs").update({ created_at: new Date(Date.now() - 4 * 86_400_000).toISOString() }).eq("id", run.id);
  const due = dueTrigger(await loadPlans(teacher.db, skill), await loadRuns(teacher.db, skill))!;
  assert.equal(due.trigger, "no_reply");
  await (await start(teacher, due.trigger, due.key)).execute!();
  const [plan] = await loadPlans(teacher.db, skill);
  assert.equal(plan.status, "draft");
  assert.notEqual(plan.change, "reduce_noise");
  assert.deepEqual(await loadPlans(mother.db, skill), []); // المسودة مخفية عن الأسرة

  // تشغيل علق مع توقف الخادم: يتحرر بعد دقيقة
  const stuck = await start(teacher, "observation", "stuck");
  await admin.from("agent_runs").update({ started_at: new Date(Date.now() - 61_000).toISOString() }).eq("id", stuck.runId!);
  const next = await start(teacher, "observation", "after");
  await next.execute!();
  [run] = await loadRuns(teacher.db, skill);
  assert.deepEqual([run.status, run.reason], ["no_action", "open_plan"]);
  assert.equal((await loadRuns(teacher.db, skill)).find(r => r.id === stuck.runId)!.status, "failed");

  // حد الدقيقة من القاعدة
  let limited = false;
  for (let i = 0; i < MAX_RUNS_PER_MINUTE && !limited; i++) {
    const r = await start(teacher, "observation", "n" + i);
    limited = !!r.limited;
    await r.execute?.();
  }
  assert(limited);

  process.env.SKILL_DEMO_MODE = "true";
  process.env.VERCEL_ENV = "production";
  assert.equal(skillDemoMode(), false); // أدوات العرض لا تعمل في الإنتاج
  console.log("Agent service passed: fallback, idempotency, isolation, no-reply, recovery, rate limit");
}
main().then(() => process.exit(0), e => { console.error(e); process.exit(1); });
