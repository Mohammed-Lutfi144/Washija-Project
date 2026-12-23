/**
 * خدمة الوكيل على Supabase محلي، دون نموذج (كأن Gemini غير متاح): البديل، التكرار، الحد، العزل، والاستئناف.
 * node --conditions=react-server --import tsx --env-file=.env.local scripts/test-agent-service.ts   (يعيد بيانات العرض أولًا)
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { assertSafeTarget } from "./safe-target.mjs";
import { AGENT_DEMO } from "../lib/agent/demo-accounts";
import { runScheduledScan } from "../lib/agent/scheduled";
import { addDaysISO, todayISO } from "../lib/dates";
import { agentAllowed, skillDemoMode } from "../lib/agent/enabled";
import { dueTrigger, loadPlans, loadRuns, MAX_RUNS_PER_MINUTE, startRun } from "../lib/agent/service";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
assertSafeTarget(url);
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
    as(AGENT_DEMO.teacher, "teacher"), as(AGENT_DEMO.parent, "parent"),
    as(AGENT_DEMO.otherTeacher, "teacher"), as(AGENT_DEMO.otherParent, "parent")]);
  const { data: skills } = await admin.from("student_skills").select("id, students!inner(full_name, school_id)").eq("students.full_name", "سامي").eq("students.school_id", AGENT_DEMO.school.id);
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
  // الفحص المجدول بلا جلسة: معلمة موقوفة لا يعمل لطلابها، ثم حالة واحدة مستحقة، ثم لا تكرار
  await admin.from("profiles").update({ is_active: false }).eq("id", teacher.actor.id);
  assert.equal((await runScheduledScan(admin, { onlyTeacher: teacher.actor.id })).checked, 0);
  await admin.from("profiles").update({ is_active: true }).eq("id", teacher.actor.id);
  const scan = await runScheduledScan(admin, { onlyTeacher: teacher.actor.id });
  assert.deepEqual([scan.checked, scan.due, scan.ran, scan.left], [3, 1, 1, 0]);
  assert.equal((await runScheduledScan(admin, { onlyTeacher: teacher.actor.id })).due, 0);
  assert.equal((await runScheduledScan(admin, { onlyTeacher: otherTeacher.actor.id })).checked, 0);
  [run] = await loadRuns(teacher.db, skill);
  assert.deepEqual([run.trigger, run.due, run.status], ["scheduled", "no_reply", "drafted"]);
  assert.equal(run.evidence!.totals.home.opportunities, 10); // المجاميع مقروءة بلا جلسة
  assert.equal((await mother.db.rpc("skill_totals_scheduled", { p_skill: skill, p_from: "2020-01-01", p_to: "2030-01-01" })).error?.code, "42501");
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

  // تجربة حان موعدها دون ملاحظات: محاولة كل يوم، ثم إحالة واحدة للمعلمة بعد أسبوع
  const trial = (review: string) => admin.from("intervention_plans").update({
    status: "active", teacher_approved_at: new Date().toISOString(), family_accepted_at: new Date().toISOString(), started_on: addDaysISO(review, -7), review_date: review,
  }).eq("id", plan.id);
  const last = async () => { const [r] = await loadRuns(teacher.db, skill); return [r.trigger, r.due, r.status, r.reason]; };
  await admin.from("skill_observations").update({ observed_on: addDaysISO(todayISO(), -30) }).eq("student_skill_id", skill);
  assert.equal((await trial(todayISO())).error, null);
  assert.equal((await runScheduledScan(admin, { onlyTeacher: teacher.actor.id })).ran, 1);
  assert.deepEqual(await last(), ["scheduled", "review_due", "no_action", "insufficient"]);
  assert.equal((await runScheduledScan(admin, { onlyTeacher: teacher.actor.id })).ran, 0);
  await trial(addDaysISO(todayISO(), -8));
  assert.equal((await runScheduledScan(admin, { onlyTeacher: teacher.actor.id })).ran, 1);
  assert.deepEqual(await last(), ["scheduled", "trial_ended", "handed", "trial_ended"]);
  assert.equal((await runScheduledScan(admin, { onlyTeacher: teacher.actor.id })).due, 0);

  // نسخة العرض على القاعدة نفسها: حساب من مدرسة أخرى لا يصل إلى الوكيل
  process.env.ENABLE_SKILL_AGENT = "true";
  assert.equal(agentAllowed({ school_id: "x" }), true);
  process.env.SKILL_DEMO_MODE = "true";
  assert.deepEqual([agentAllowed({ school_id: "x" }), agentAllowed({ school_id: null }), agentAllowed({ school_id: AGENT_DEMO.school.id })], [false, false, true]);
  process.env.VERCEL_ENV = "production";
  assert.equal(skillDemoMode(), false); // أدوات العرض لا تعمل في الإنتاج
  console.log("Agent service passed: fallback, idempotency, isolation, scheduled scan, recovery, rate limit");
}
main().then(() => process.exit(0), e => { console.error(e); process.exit(1); });
