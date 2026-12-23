// مسار الفحص المجدول عبر HTTP على خادم محلي: node --env-file=.env.local scripts/test-agent-cron.mjs [disabled|no-schema|due]
// due: بعد skill-demo.ts --baseline. يضع سؤالًا بلا رد منذ أربعة أيام، ثم يتأكد أن المسار وحده يشغّل الوكيل
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { assertSafeTarget } from "./safe-target.mjs";

const base = process.env.SKILL_BASE_URL ?? "http://127.0.0.1:3100";
assert(["127.0.0.1", "localhost"].includes(new URL(base).hostname), "Local only");
const get = authorization => fetch(base + "/api/cron/agent", { headers: authorization ? { authorization } : {} });
for (const bad of [null, "Bearer ", "Bearer wrong", "Bearer undefined"]) assert.equal((await get(bad)).status, 401);
const mode = process.argv[2];
let db, skill;
if (mode === "due") {
  assertSafeTarget(process.env.NEXT_PUBLIC_SUPABASE_URL);
  db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const found = await db.from("student_skills").select("id, students!inner(full_name, teacher_id, school_id)").eq("is_active", true).eq("students.full_name", "سامي").eq("students.school_id", "a9e27000-0000-4000-8000-000000000001").single();
  assert.equal(found.error, null);
  skill = found.data.id;
  // يوم عادي: المهمة تعيد العرض أولًا، فلا يبقى ما تركه زائر
  await db.from("audit_log").delete().eq("action", "demo.reset");
  const first = await (await get(`Bearer ${process.env.CRON_SECRET}`)).json();
  assert.deepEqual([first.demo, first.due], ["reset", 0]);
  // ملاحظة المدرسة الناقصة في بداية العرض، ليكفي القياس
  const old = await db.from("skill_observations").select("*").eq("student_skill_id", skill).eq("environment", "school").limit(1).single();
  const { observer_id, environment, context, simulated } = old.data;
  const at = new Date(Date.now() - 4 * 86_400_000).toISOString();
  for (const p of [
    db.from("skill_observations").insert({ student_skill_id: skill, observer_id, environment, context, simulated, request_id: crypto.randomUUID(), status: "observed", opportunities: 2, independent: 2, prompted: 0 }),
    db.from("agent_runs").insert({ student_skill_id: skill, created_by: found.data.students.teacher_id, trigger: "observation", input_key: "cron-test", source: "mock", status: "question", question: { ar: "سؤال؟", en: "Question?" }, evidence: {}, created_at: at, finished_at: at }),
  ]) assert.equal((await p).error, null);
}
const res = await get(`Bearer ${process.env.CRON_SECRET}`), body = await res.json();
// ميزة مشغّلة على قاعدة بلا جداولها خطأ إعداد: يظهر فاشلًا في سجل المهام المجدولة، دون تفاصيل في الرد
assert.equal(res.status, mode === "no-schema" ? 500 : 200);
if (mode === "no-schema") assert.deepEqual(body, { error: "failed" });
else if (mode === "disabled") assert.deepEqual(body, { skipped: "disabled" });
else assert.deepEqual([typeof body.checked, body.left], ["number", 0]);
if (mode === "due") {
  assert.equal(body.demo, "wait"); // أعيد العرض قبل أقل من دقيقة، فبقي السؤال في مكانه
  assert.deepEqual([body.due, body.ran], [1, 1]);
  const { data: [run] } = await db.from("agent_runs").select("trigger, due, status").eq("student_skill_id", skill).order("created_at", { ascending: false }).limit(1);
  assert.deepEqual(run, { trigger: "scheduled", due: "no_reply", status: "drafted" });
  assert.equal((await (await get(`Bearer ${process.env.CRON_SECRET}`)).json()).due, 0); // لا تكرار
}
assert(!/[ء-ي]/.test(JSON.stringify(body)));
console.log("Cron route passed", JSON.stringify(body));
