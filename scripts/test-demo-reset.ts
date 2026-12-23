/**
 * إعادة العرض وحد الاستدعاءات على Supabase محلي:
 * node --conditions=react-server --import tsx --env-file=.env.local scripts/test-demo-reset.ts   (يعيد بيانات العرض أولًا)
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { AGENT_DEMO } from "../lib/agent/demo-accounts";
import { demoGuard, demoLimit, takeDemoCall } from "../lib/agent/demo-quota";
import { demoStarted, resetDemo, restartDemoSchool } from "../lib/agent/demo-reset";
import { failedRun, loadPlans, loadRuns, startRun } from "../lib/agent/service";
import { todayISO } from "../lib/dates";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
assert(["127.0.0.1", "localhost"].includes(new URL(url).hostname), "Local only");
Object.assign(process.env, { SKILL_AGENT_MODEL: "mock", SKILL_AGENT_MOCK_MS: "0" });
delete process.env.VERCEL;
delete process.env.DEMO_GEMINI_DAILY_LIMIT;
const seed = (...a: string[]) => execFileSync(process.execPath, ["--conditions=react-server", "--import", "tsx", "scripts/skill-demo.ts", ...a], { stdio: ["ignore", "ignore", "inherit"] });
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, options);
const school = AGENT_DEMO.school.id;
const audit = () => admin.from("audit_log").delete().eq("school_id", school).like("action", "demo.%");
const used = async () => (await admin.from("audit_log").select("id", { count: "exact", head: true }).eq("action", "demo.gemini")).count;
const state = async () => {
  const [s, o, k] = await Promise.all([
    admin.from("students").select("id, full_name, strengths").eq("school_id", school).order("id"),
    admin.from("skill_observations").select("id, independent, observed_on").order("id"),
    admin.from("student_skills").select("id, student_id, skill_key, goal_percent, is_active").order("id")]);
  return { s: s.data, o: o.data, k: k.data };
};

async function main() {
  seed("--exact");
  await audit();
  const start = await resetDemo(admin, "exact"), clean = await state();
  assert.equal(clean.s!.length, 3);
  assert.equal(await demoStarted(admin), false);
  const db = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, options);
  const { data: session, error } = await db.auth.signInWithPassword({ email: AGENT_DEMO.teacher, password: process.env.DEMO_PASSWORD! });
  assert.equal(error, null);
  const actor = { id: session.user!.id }, skill = start.skill;

  // حد اليوم: 60 افتراضيًا. بعده يكمل الوكيل بالقواعد ويظهر ذلك في سجله
  assert.equal(demoLimit(), 60);
  for (const [raw, n] of [["", 60], ["abc", 60], ["-1", 60], ["0", 0], ["5", 5]] as const) { process.env.DEMO_GEMINI_DAILY_LIMIT = raw; assert.equal(demoLimit(), n); }
  process.env.DEMO_GEMINI_DAILY_LIMIT = "1";
  await (await startRun(db, admin, actor, skill, "teacher_request", "one")).execute!();
  let [run] = await loadRuns(db, skill);
  assert.deepEqual([run.status, run.source, await used()], ["question", "mock", 1]);
  assert.equal(await demoStarted(admin), true);
  await resetDemo(admin, "exact"); // إعادة العرض لا تصفّر العدّاد
  await (await startRun(db, admin, actor, skill, "teacher_request", "two")).execute!();
  [run] = await loadRuns(db, skill);
  assert.deepEqual([run.status, run.source, run.metrics!.model_calls, await used()], ["question", "fallback", 0, 1]);
  assert(run.steps.some(s => s.data.outcome === "demo_limit"));

  // المدارس الأخرى: لا فحص ولا عدّ
  assert.equal(demoGuard("00000000-0000-4000-8000-000000000000"), undefined);
  assert.equal(demoGuard(null), undefined);
  await assert.rejects(demoGuard(school)!(), /Demo limit/);
  // طلبات متزامنة لا تتجاوز الحد، واليوم التالي يبدأ من الصفر
  const many = await Promise.all(Array.from({ length: 12 }, () => takeDemoCall(admin, 5)));
  assert.equal(many.filter(Boolean).length, 4);
  assert.equal(await used(), 5);
  assert.equal(await takeDemoCall(admin, 5), false);

  // تشغيل توقف في منتصفه: يظهر متوقفًا، والإعادة تكمل الحدث نفسه دون تشغيل ثانٍ
  await resetDemo(admin, "exact");
  const stuck = await startRun(db, admin, actor, skill, "observation", "a:b");
  assert.equal(await failedRun(admin, skill), null);
  await admin.from("agent_runs").update({ started_at: new Date(Date.now() - 61_000).toISOString() }).eq("id", stuck.runId!);
  assert.equal((await loadRuns(db, skill))[0].status, "failed");
  const failed = (await failedRun(admin, skill))!;
  assert.deepEqual(failed, { trigger: "observation", key: "a:b" });
  const again = await startRun(db, admin, actor, skill, failed.trigger, failed.key);
  assert.equal(again.runId, stuck.runId);
  await again.execute!();
  const runs = await loadRuns(db, skill);
  assert.deepEqual([runs.length, runs[0].status], [1, "question"]);

  // عبث زائر: طالب جديد، واسم معدّل، ومهارة أخرى، وخطة مفتوحة، وتشغيل لم ينته
  const sami = start.student;
  await admin.from("students").insert({ school_id: school, teacher_id: actor.id, full_name: "زائر", birth_date: "2019-01-01", need_type: "توحد" });
  await admin.from("students").update({ full_name: "اسم آخر", strengths: "x" }).eq("id", sami);
  await admin.from("daily_logs").insert({ student_id: sami, teacher_id: actor.id, learned_today: "x", behavior_notes: "y" });
  assert.equal((await db.rpc("assign_skill", { p_student: sami, p_key: "custom_12345678", p_name: "مهارة أخرى", p_definition: "تعريف آخر للمهارة", p_goal: 60 })).error, null);
  const running = await startRun(db, admin, actor, start.skill, "observation", "late");

  // زران في اللحظة نفسها: إعادة واحدة. ثم انتظار، ثم إعادة بعد الدقيقة
  const both = await Promise.all([restartDemoSchool(admin, "visitor"), restartDemoSchool(admin, "visitor")]);
  assert.deepEqual(both.map(r => r.ok).sort(), [false, true]);
  await running.execute?.(); // تشغيل بدأ قبل الإعادة ينتهي بهدوء ولا يترك أثرًا
  const base = await state();
  assert.deepEqual(base.s, clean.s);
  assert.equal(base.o!.length, 20);
  assert.equal(base.k!.length, 3);
  assert(base.k!.every(k => k.is_active && k.goal_percent === 80));
  assert.deepEqual([(await loadRuns(admin, skill)).length, (await loadPlans(admin, skill)).length, await demoStarted(admin)], [0, 0, false]);
  assert.equal((await admin.from("daily_logs").select("id").eq("student_id", sami)).data!.length, 0);
  const early = await restartDemoSchool(admin, "visitor");
  assert(!early.ok && early.code === "wait" && early.seconds > 0 && early.seconds <= 60);
  const past = new Date(Date.now() - 61_000).toISOString();
  await admin.from("audit_log").update({ created_at: past, id: crypto.randomUUID() }).eq("action", "demo.reset");
  assert.deepEqual(await restartDemoSchool(admin, "daily"), { ok: true });
  // الجلسة المفتوحة بقيت صالحة بعد كل الإعادات
  assert.equal((await db.from("students").select("id").eq("id", sami)).data!.length, 1);
  assert.equal(base.o!.every(o => o.observed_on < todayISO()), true);
  await audit();
  seed("--baseline");
  console.log("Demo reset passed: cooldown, twin presses, visitor changes, live session, daily limit with fallback, stopped run retried");
}
main().then(() => process.exit(0), e => { console.error(e); process.exit(1); });
