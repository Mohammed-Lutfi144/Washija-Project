/**
 * اختبار سياسات RLS محليًا على Postgres مضمّن (PGlite) دون لمس مشروع Supabase.
 * يطبّق كل الهجرات بالترتيب، ثم يختبر الأدوار الأربعة وعزل المدارس.
 * التشغيل: npm run test:rls
 */
import { readdirSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

const db = new PGlite();
let failures = 0;
let section = "";

function check(name: string, ok: boolean, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${section ? `[${section}] ` : ""}${name}${detail ? `  — ${detail}` : ""}`);
}

/** ينفذ استعلامًا بصلاحيات مستخدم مسجّل معيّن (كما يفعل PostgREST). */
async function as<T = Record<string, unknown>>(uid: string | null, sql: string, params: unknown[] = []) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [uid ?? ""]);
  await db.exec(uid ? "set role authenticated" : "set role anon");
  try {
    return { rows: (await db.query<T>(sql, params)).rows, error: null as string | null };
  } catch (e) {
    return { rows: [] as T[], error: (e as Error).message, code: (e as { code?: string }).code };
  } finally {
    await db.exec("reset role");
  }
}

const one = async <T>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows[0];
const count = (r: { rows: unknown[] }) => r.rows.length;

async function main() {
  await db.exec(read("supabase/tests/auth-stub.sql"));
  for (const f of readdirSync(join(root, "supabase/migrations")).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(read(`supabase/migrations/${f}`));
  }

  // ---------------- المدارس ----------------
  const schoolA = (await one<{ id: string }>("insert into schools (name) values ('مدرسة أ') returning id")).id;
  const schoolB = (await one<{ id: string }>("insert into schools (name) values ('مدرسة ب') returning id")).id;
  const demo = await one<{ n: number }>("select count(*)::int n from schools where name = 'مدرسة العرض'");
  section = "migration";
  check("data migration creates the demo school", demo.n === 1);

  // ---------------- المستخدمون (الدور من app_metadata كما ينشئهم الخادم) ----------------
  const ids = {
    superAdmin: "00000000-0000-0000-0000-0000000000f0",
    adminA: "00000000-0000-0000-0000-0000000000a1",
    adminB: "00000000-0000-0000-0000-0000000000b1",
    teacherA: "00000000-0000-0000-0000-00000000000a",
    teacherA2: "00000000-0000-0000-0000-00000000000c",
    teacherB: "00000000-0000-0000-0000-00000000000b",
    parent1: "00000000-0000-0000-0000-000000000001",
    parent2: "00000000-0000-0000-0000-000000000002",
    parentB: "00000000-0000-0000-0000-000000000004",
    newParent: "00000000-0000-0000-0000-000000000003",
    selfSignup: "00000000-0000-0000-0000-0000000000ee",
  };
  const users: [string, string, string | null, string | null, string][] = [
    [ids.superAdmin, "super_admin", null, "root.admin", "المشرف"],
    [ids.adminA, "school_admin", schoolA, "admin.a", "مدير أ"],
    [ids.adminB, "school_admin", schoolB, "admin.b", "مدير ب"],
    [ids.teacherA, "teacher", schoolA, "teacher.a", "معلمة أ"],
    [ids.teacherA2, "teacher", schoolA, "teacher.a2", "معلمة أ2"],
    [ids.teacherB, "teacher", schoolB, "teacher.b", "معلم ب"],
    [ids.parent1, "parent", schoolA, null, "ولي أمر 1"],
    [ids.parent2, "parent", schoolA, null, "ولي أمر 2"],
    [ids.parentB, "parent", schoolB, null, "ولي أمر ب"],
    [ids.newParent, "parent", schoolA, null, "ولي أمر جديد"],
  ];
  for (const [id, role, school, username, name] of users) {
    await db.query("insert into auth.users (id, email, raw_app_meta_data) values ($1, $2, $3)", [
      id,
      `${id}@test`,
      JSON.stringify({ role, school_id: school, username, full_name: name, must_change_password: role !== "super_admin" }),
    ]);
  }
  // تسجيل عام (المفتاح العام): دور في user_metadata فقط ← يجب ألا يُمنح شيئًا
  await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, 'x@test', $2)", [
    ids.selfSignup,
    JSON.stringify({ role: "teacher", full_name: "دخيل" }),
  ]);

  section = "signup";
  const prof = await one<{ role: string; school_id: string; username: string; must_change_password: boolean }>(
    "select role, school_id, username, must_change_password from profiles where id = $1",
    [ids.teacherA],
  );
  check("server-created user gets profile from app_metadata", prof?.role === "teacher" && prof.school_id === schoolA && prof.username === "teacher.a" && prof.must_change_password);
  const intruder = await one<{ n: number }>("select count(*)::int n from profiles where id = $1", [ids.selfSignup]);
  check("public sign-up with role in user_metadata gets NO profile", intruder.n === 0);
  const intruderStudents = await as(ids.selfSignup, "select id from students");
  check("public sign-up user can read nothing", count(intruderStudents) === 0);
  const badSuper = await db
    .query("insert into auth.users (id, email, raw_app_meta_data) values (gen_random_uuid(), 'y@test', $1)", [JSON.stringify({ role: "super_admin", school_id: schoolA })])
    .then(() => null)
    .catch((e: Error) => e.message);
  check("super_admin with a school is rejected by constraint", !!badSuper);
  const badUser = await db
    .query("insert into auth.users (id, email, raw_app_meta_data) values (gen_random_uuid(), 'z@test', $1)", [JSON.stringify({ role: "teacher", school_id: schoolA, username: "Bad Name!" })])
    .then(() => null)
    .catch((e: Error) => e.message);
  check("invalid username format is rejected", !!badUser);

  // ---------------- بيانات الطلاب (بصلاحيات المالك؛ المدرسة تُضبط تلقائيًا) ----------------
  const mk = async (teacher: string, name: string) =>
    (await one<{ id: string; invite_code: string; school_id: string }>(
      "insert into students (teacher_id, full_name, birth_date, need_type, health_notes) values ($1, $2, '2018-01-01', 'توحد', 'سري') returning id, invite_code, school_id",
      [teacher, name],
    ))!;
  const s1 = await mk(ids.teacherA, "طالب 1");
  const s2 = await mk(ids.teacherA, "طالب 2");
  const s3 = await mk(ids.teacherB, "طالب ب");
  section = "students";
  check("student school is set from the teacher automatically", s1.school_id === schoolA && s3.school_id === schoolB);
  const mismatch = await db
    .query("insert into students (teacher_id, school_id, full_name, birth_date, need_type) values ($1, $2, 'x', '2018-01-01', 'x')", [ids.teacherA, schoolB])
    .then(() => null)
    .catch((e: Error) => e.message);
  check("student school must match the teacher's school", mismatch?.includes("student_school_mismatch") ?? false);

  await db.query("insert into guardian_links values ($1, $2, 'أم')", [s1.id, ids.parent1]);
  await db.query("insert into guardian_links values ($1, $2, 'أب')", [s2.id, ids.parent2]);
  await db.query("insert into guardian_links values ($1, $2, 'أب')", [s3.id, ids.parentB]);

  section = "skills";
  const assign = async (student: string) => (await one<{ id: string }>(
    "insert into student_skills(student_id, skill_key, name, definition) values ($1,'help','طلب المساعدة','مبادرة أثناء اللعب') returning id",
    [student],
  )).id;
  const skill = await assign(s1.id);
  const foreignSkill = await assign(s3.id);
  await assert.rejects(assign(s1.id), { code: "23505" });
  await assert.rejects(db.query("update student_skills set definition='changed' where id=$1", [skill]), { code: "23514" });
  const schoolRow = {
    student_skill_id: skill, observer_id: ids.teacherA, environment: "school", status: "observed",
    opportunities: 10, independent: 9, prompted: 1, prompt_type: "verbal", context: "لعب",
  };
  const homeRow = { ...schoolRow, observer_id: ids.parent1, environment: "home", independent: 3, prompted: 5 };
  const record = (uid: string | null, changes: Record<string, unknown> = {}) => {
    const row = { ...schoolRow, request_id: crypto.randomUUID(), ...changes };
    const keys = Object.keys(row);
    return as(uid, `insert into skill_observations (${keys.join(",")})
      values (${keys.map((_, i) => "$" + (i + 1)).join(",")}) returning id`, Object.values(row));
  };
  async function visible(uid: string, skills: number, notes: number, label: string) {
    const a = await as(uid, "select id from student_skills where id=$1", [skill]);
    const b = await as(uid, "select note from skill_observations where student_skill_id=$1", [skill]);
    check(label, !a.error && !b.error && count(a) === skills && count(b) === notes, a.error ?? b.error ?? "");
  }
  // اختيار المهارة: للمعلمة وحدها ولطلابها فقط
  const choose = (uid: string | null, student: string, key = "turn", goal = 70) =>
    as<{ assign_skill: string }>(uid, "select public.assign_skill($1,$2,'انتظار الدور','ينتظر دوره في اللعب دون تذكير',$3,'الصف',null)", [student, key, goal]);
  for (const role of ["teacherA2", "teacherB", "parent1", "parent2", "adminA", "superAdmin", "selfSignup"] as const) {
    check(role + " cannot assign a skill", (await choose(ids[role], s2.id)).code === "42501");
  }
  check("anon cannot assign a skill", (await choose(null, s2.id)).code === "42501");
  check("no direct skill insert", (await as(ids.teacherA, "insert into student_skills(student_id, skill_key, name, definition) values ($1,'x','xxx','xxxxxxxxxxx')", [s2.id])).code === "42501");
  const chosen = (await choose(ids.teacherA, s2.id)).rows[0]?.assign_skill;
  check("teacher assigns a skill", !!chosen);
  check("goal changes in place", (await choose(ids.teacherA, s2.id, "turn", 90)).rows[0]?.assign_skill === chosen);
  check("goal out of range", (await choose(ids.teacherA, s2.id, "turn", 20)).code === "23514");
  await db.query("insert into agent_runs(student_skill_id, created_by, trigger, input_key, source, status, question, finished_at) values ($1,$2,'observation','q','mock','question','{\"ar\":\"a\",\"en\":\"b\"}',now())", [chosen, ids.teacherA]);
  const replaced = (await choose(ids.teacherA, s2.id, "tidy")).rows[0]?.assign_skill;
  const history = await one<{ active: number; total: number; q: string }>("select count(*) filter (where is_active)::int active, count(*)::int total, (select status from agent_runs where input_key='q') q from student_skills where student_id=$1", [s2.id]);
  check("one active skill, history kept, question closed", !!replaced && replaced !== chosen && history.active === 1 && history.total === 2 && history.q === "closed");
  check("other family cannot see the skill", count(await as(ids.parent1, "select id from student_skills where student_id=$1", [s2.id])) === 0);
  await db.query("delete from agent_runs where input_key='q'");
  await db.query("delete from student_skills where student_id=$1", [s2.id]);

  type Result = Awaited<ReturnType<typeof record>>;
  async function expectWrite(label: string, task: Promise<Result>, expected?: string) {
    const result = await task;
    const ok = expected ? result.code === expected : !result.error && count(result) === 1;
    check(label, ok, ok ? "" : result.error ?? "unexpected result");
  }
  const request_id = crypto.randomUUID();
  await expectWrite("teacher school", record(ids.teacherA, { request_id }));
  await expectWrite("parent home", record(ids.parent1, homeRow));
  await visible(ids.teacherA, 1, 1, "teacher reads skill and only own note");
  await visible(ids.parent1, 1, 1, "parent reads skill and only own note");
  await expectWrite("same observer request cannot replay", record(ids.teacherA, { request_id }), "23505");
  await expectWrite("new request on same day", record(ids.teacherA));
  const saved = (await db.query<Record<string, string | number>>(
    "select environment,opportunities::int,independent::int,prompted::int from skill_observations order by environment",
  )).rows;
  check("synthetic totals round trip", JSON.stringify(saved.map(Object.values)) ===
    JSON.stringify([["home",10,3,5],["school",10,9,1],["school",10,9,1]]));
  for (const table of ["daily_logs", "home_activities", "reports"]) {
    check("independent of " + table, (await db.query(`select id from ${table}`)).rows.length === 0);
  }
  for (const role of ["teacherA2","teacherB","parent2","parentB","adminA","superAdmin","selfSignup"] as const) {
    const uid = ids[role];
    await visible(uid, 0, 0, role + " cannot read");
    await expectWrite(role + " cannot write", record(uid, {
      observer_id: uid, environment: role.startsWith("parent") ? "home" : "school",
    }), "42501");
  }
  for (const table of ["student_skills", "skill_observations"]) {
    check("anon cannot read " + table, (await as(null, "select * from " + table)).code === "42501");
  }
  await expectWrite("anon cannot write", record(null), "42501");
  for (const row of [schoolRow, homeRow]) {
    const other = row === homeRow ? schoolRow : homeRow;
    const uid = row.observer_id;
    await expectWrite("forged observer", record(uid, other), "42501");
    await expectWrite("forged environment", record(uid, { ...row, environment: other.environment }), "42501");
    await expectWrite("wrong student", record(uid, { ...row, student_skill_id: foreignSkill }), "42501");
    for (const sql of ["update skill_observations set note = 'changed'", "delete from skill_observations"]) {
      check("no mutation of other notes", (await as(uid, sql + " where observer_id=$1", [other.observer_id])).code === "42501");
    }
    check("no reassignment", (await as(uid, "update student_skills set student_id=$1", [s2.id])).code === "42501");
  }
  await expectWrite("reject backdating", record(ids.teacherA, { observed_on: "2001-01-01" }), "42501");

  section = "skill totals";
  const today = (await one<{ d: string }>("select (now() at time zone 'Asia/Riyadh')::date::text d")).d;
  const totals = (uid: string | null, from = today, to = today) =>
    as<Record<string, unknown>>(uid, "select * from skill_totals($1,$2,$3) order by environment", [skill, from, to]);
  for (const uid of [ids.teacherA, ids.parent1]) {
    const r = await totals(uid);
    check("both parties read totals", JSON.stringify(r.rows.map(x => [x.environment, +(x.opportunities as string), +(x.independent as string), x.days])) ===
      JSON.stringify([["home", 10, 3, 1], ["school", 20, 18, 1]]), r.error ?? "");
    check("totals never expose notes or authors", !r.rows.some(x => "note" in x || "observer_id" in x || "context" in x));
  }
  check("period is respected", count(await totals(ids.teacherA, "2001-01-01", "2001-01-07")) === 0);
  for (const role of ["teacherA2", "teacherB", "parent2", "parentB", "adminA", "superAdmin", "selfSignup"] as const) {
    const r = await totals(ids[role]);
    check(role + " gets no totals", !r.error && count(r) === 0, r.error ?? "");
  }
  check("anon cannot call totals", (await totals(null)).code === "42501");
  await expectWrite("users cannot mark rows simulated", record(ids.teacherA, { simulated: true }), "42501");

  section = "skills";
  const zero = { opportunities: 0, independent: 0, prompted: 0, prompt_type: null };
  for (const status of ["no_opportunity","unobserved"]) {
    await expectWrite(status, record(ids.teacherA, { ...zero, status }));
    await expectWrite(status + " rejects attempts", record(ids.teacherA, { status }), "23514");
  }
  for (const invalid of [
    { independent: -1 }, { prompted: -1 }, { opportunities: -1 }, { independent: 1.5 },
    { opportunities: 10.5 }, { independent: 2, prompted: 1.1 }, { independent: 10 },
    zero, { prompt_type: null }, { prompt_type: "invalid" }, { prompted: 0 },
    { status: "invalid" }, { context: " \t" }, { note: "ن".repeat(501) },
  ]) await expectWrite("invalid " + Object.keys(invalid).join("/"), record(ids.teacherA, invalid), "23514");

  section = "agent plans";
  const evidence = "{}";
  const newRun = async (key: string, answer: string | null = null) => (await one<{ id: string }>(
    `insert into agent_runs(student_skill_id, created_by, trigger, input_key, source, status, evidence, question, answer, answered_by, answered_at, finished_at)
     values ($1,$2,'observation',$3,'mock',$4,$5,'{"ar":"كيف المكان؟","en":"How is it?"}',$6::text,case when $6::text is null then null else $7::uuid end,case when $6::text is null then null else now() end,now()) returning id`,
    [skill, ids.teacherA, key, answer ? "answered" : "question", evidence, answer, ids.parent1])).id;
  const newPlan = async (run: string) => (await one<{ id: string }>(
    `insert into intervention_plans(student_skill_id, run_id, environment, change, hypothesis, action, baseline)
     values ($1,$2,'home','help_card','{"ar":"قد يساعد وضع البطاقة قريبًا","en":"A card nearby may help"}','{"ar":"ضعوا بطاقة المساعدة قرب اللعبة","en":"Keep the help card near the toy"}','{}') returning id`, [skill, run])).id;
  const decide = (uid: string | null, plan: string, decision: string, version = 1) =>
    as<{ s: string }>(uid, "select decide_plan($1,$2,$3) s", [plan, version, decision]);
  const state = async (plan: string) => (await one<{ status: string }>("select status from intervention_plans where id=$1", [plan])).status;
  const run = await newRun("k1");
  await assert.rejects(newRun("k1"), { code: "23505" });
  await assert.rejects(newRun("k2"), { code: "23505" });
  check("no duplicate run or second open question", true);
  const running = (key: string) => db.query("insert into agent_runs(student_skill_id, created_by, trigger, input_key) values ($1,$2,'observation',$3)", [skill, ids.teacherA, key]);
  await running("r1");
  await assert.rejects(running("r2"), { code: "23505" });
  await db.query("delete from agent_runs where input_key='r1'");
  check("one running agent per skill", true);
  const openPlanGuard = async (label: string) => check(label, (await choose(ids.teacherA, s1.id)).code === "P0001");
  const ask = (uid: string | null) => as(uid, "select * from skill_question($1)", [skill]);
  check("parent sees the question", count(await ask(ids.parent1)) === 1);
  check("teacher sees the run", count(await as(ids.teacherA, "select id from agent_runs")) === 1);
  for (const uid of [ids.parent2, ids.parentB, ids.teacherA2, ids.adminA, ids.superAdmin]) {
    check("others get no question", count(await ask(uid)) === 0);
    check("others see no runs", count(await as(uid, "select id from agent_runs")) === 0);
    check("others cannot answer", (await as(uid, "select answer_skill_question($1,'quiet')", [run])).code === "42501");
  }
  check("parent cannot read run evidence", count(await as(ids.parent1, "select id from agent_runs")) === 0);
  check("teacher cannot answer for the family", (await as(ids.teacherA, "select answer_skill_question($1,'quiet')", [run])).code === "42501");
  check("invalid answer rejected", (await as(ids.parent1, "select answer_skill_question($1,'x')", [run])).code === "23514");
  check("family answers", !(await as(ids.parent1, "select answer_skill_question($1,'quiet')", [run])).error);
  for (const uid of [ids.teacherA, ids.parent1]) {
    check("users cannot write runs", (await as(uid, "update agent_runs set status='closed'")).code === "42501");
    check("users cannot create runs", (await as(uid, "insert into agent_runs(student_skill_id, created_by, trigger, input_key) values ($1,$2,'observation','x')", [skill, uid])).code === "42501");
    check("users cannot create plans", (await as(uid, "insert into intervention_plans(student_skill_id, run_id) values ($1,$2)", [skill, run])).code === "42501");
  }
  check("same answer replays", !(await as(ids.parent1, "select answer_skill_question($1,'quiet')", [run])).error);
  check("answer cannot change", (await as(ids.parent1, "select answer_skill_question($1,'tv_on')", [run])).code === "P0001");

  const plan = await newPlan(run);
  await assert.rejects(newPlan(run), { code: "23505" });
  const sees = async (uid: string) => count(await as(uid, "select id from intervention_plans where id=$1", [plan]));
  check("draft visible to teacher only", (await sees(ids.teacherA)) === 1 && (await sees(ids.parent1)) === 0);
  check("family cannot accept a draft", (await decide(ids.parent1, plan, "accept")).code === "42501");
  check("teacher cannot skip to start", (await decide(ids.teacherA, plan, "start")).code === "P0001");
  for (const uid of [ids.teacherA2, ids.teacherB, ids.parent2, ids.adminA, ids.superAdmin]) {
    check("unrelated account cannot decide", (await decide(uid, plan, "approve")).code === "42501");
  }
  check("anon cannot decide", (await decide(null, plan, "approve")).code === "42501");
  for (const uid of [ids.teacherA, ids.parent1]) {
    check("no direct status write", (await as(uid, "update intervention_plans set status='active'")).code === "42501");
  }
  await assert.rejects(db.query("update intervention_plans set status='active', started_on=now(), review_date=now() where id=$1", [plan]), { code: "23514" });
  check("server key cannot activate without approvals", true);
  check("teacher approves", (await decide(ids.teacherA, plan, "approve")).rows[0]?.s === "teacher_approved");
  check("approval replays", (await decide(ids.teacherA, plan, "approve")).rows[0]?.s === "teacher_approved");
  check("family now sees it", (await sees(ids.parent1)) === 1 && (await sees(ids.parent2)) === 0);
  check("teacher alone cannot start", (await decide(ids.teacherA, plan, "start")).code === "P0001");
  check("teacher cannot accept for family", (await decide(ids.teacherA, plan, "accept")).code === "P0001");
  check("family accepts", (await decide(ids.parent1, plan, "accept")).rows[0]?.s === "family_accepted");
  check("family cannot start", (await decide(ids.parent1, plan, "start")).code === "P0001");
  const revise = (uid: string, version: number) =>
    as(uid, "select revise_plan($1,$2,'قد يساعد تكرار اللعبة نفسها','استخدموا لعبة المدرسة نفسها في البيت')", [plan, version]);
  check("family cannot edit", (await revise(ids.parent1, 1)).code === "42501");
  check("edit returns to draft", !(await revise(ids.teacherA, 1)).error && (await state(plan)) === "draft" && (await sees(ids.parent1)) === 0);
  check("old version cannot be approved", (await decide(ids.teacherA, plan, "approve", 1)).code === "P0001");
  await decide(ids.teacherA, plan, "approve", 2);
  check("family requests changes", (await decide(ids.parent1, plan, "revise", 2)).rows[0]?.s === "revision_requested");
  check("changes requested blocks start", (await decide(ids.teacherA, plan, "start", 2)).code === "P0001");
  await revise(ids.teacherA, 2);
  await decide(ids.teacherA, plan, "approve", 3);
  await decide(ids.parent1, plan, "accept", 3);
  check("starts after both approvals", (await decide(ids.teacherA, plan, "start", 3)).rows[0]?.s === "active");
  await openPlanGuard("skill cannot change during a trial");
  const dates = await one<{ n: number }>("select review_date - started_on n from intervention_plans where id=$1", [plan]);
  check("review date is set", dates.n === 7);
  check("active plan cannot be edited", (await revise(ids.teacherA, 3)).code === "P0001");
  await assert.rejects(newRun("k3", "quiet").then(newPlan), { code: "23505" });
  check("one open plan per skill", true);
  await db.query("update intervention_plans set status='completed', outcome='{}', completed_at=now() where id=$1", [plan]);
  const nextPlan = await newPlan((await one<{ id: string }>("select id from agent_runs where input_key='k3'")).id);
  await decide(ids.teacherA, nextPlan, "approve");
  check("family rejects", (await decide(ids.parent1, nextPlan, "reject")).rows[0]?.s === "rejected");
  check("rejected plan cannot start", (await decide(ids.teacherA, nextPlan, "start")).code === "P0001");

  section = "skills";
  await db.query("update student_skills set is_active=false where id=$1", [skill]);
  await expectWrite("inactive skill", record(ids.teacherA), "42501");
  await visible(ids.teacherA, 1, 4, "deactivation preserves history");
  await db.query("update student_skills set is_active=true where id=$1", [skill]);
  await db.query("delete from guardian_links where student_id=$1 and parent_id=$2", [s1.id, ids.parent1]);
  await visible(ids.parent1, 0, 0, "unlink removes read access");
  await expectWrite("unlink removes insert", record(ids.parent1, homeRow), "42501");
  await db.query("insert into guardian_links values ($1,$2,'أم')", [s1.id, ids.parent1]);

  section = "students";
  const acts: Record<string, string> = {};
  for (const [s, t] of [[s1, ids.teacherA], [s2, ids.teacherA], [s3, ids.teacherB]] as const) {
    const log = (await one<{ id: string }>(
      "insert into daily_logs (student_id, teacher_id, learned_today, behavior_notes) values ($1, $2, 'x', 'y') returning id",
      [s.id, t],
    ))!;
    acts[s.id] = (await one<{ id: string }>(
      "insert into home_activities (log_id, student_id, title, instructions) values ($1, $2, 'نشاط', 'خطوات') returning id",
      [log.id, s.id],
    ))!.id;
    await db.query("insert into reports (log_id, student_id, content, source) values ($1, $2, '{}', 'fallback')", [log.id, s.id]);
    await db.query(
      `insert into patterns (student_id, scope, category, title, description, evidence, status)
       values ($1, 'weekly', 'strength', 'معتمد', 'd', '[]', 'approved'), ($1, 'weekly', 'behavior', 'معلّق', 'd', '[]', 'pending')`,
      [s.id],
    );
  }
  await db.query("insert into chat_messages (student_id, parent_id, role, content) values ($1, $2, 'user', 'سؤال')", [s1.id, ids.parent1]);
  await db.query("insert into audit_log (actor_id, school_id, action) values ($1, $2, 'user.create')", [ids.superAdmin, schoolA]);

  // ================= ولي الأمر (كما سبق) =================
  section = "parent";
  const p1Students = await as<{ id: string }>(ids.parent1, "select id from students");
  check("parent sees only their own child", count(p1Students) === 1 && p1Students.rows[0].id === s1.id);
  check("direct read of another student by id → nothing", count(await as(ids.parent1, "select * from students where id = $1", [s2.id])) === 0);
  for (const t of ["daily_logs", "home_activities", "reports", "patterns"]) {
    const r = await as(ids.parent1, `select * from ${t} where student_id = $1`, [s2.id]);
    check(`cannot read another child's ${t}`, count(r) === 0 && !r.error, r.error ?? "");
  }
  const pats = await as<{ title: string }>(ids.parent1, "select title from patterns");
  check("sees only approved patterns", count(pats) === 1 && pats.rows[0].title === "معتمد");
  check("cannot respond to another child's activity", !!(await as(ids.parent1, "insert into activity_responses (activity_id, parent_id, status) values ($1, $2, 'done')", [acts[s2.id], ids.parent1])).error);
  const own = await as(ids.parent1, "insert into activity_responses (activity_id, parent_id, status) values ($1, $2, 'partial')", [acts[s1.id], ids.parent1]);
  check("can respond to own child's activity", own.error === null, own.error ?? "");
  check("cannot impersonate another parent", !!(await as(ids.parent2, "insert into activity_responses (activity_id, parent_id, status) values ($1, $2, 'done')", [acts[s2.id], ids.parent1])).error);
  check("cannot chat about another child", !!(await as(ids.parent1, "insert into chat_messages (student_id, parent_id, role, content) values ($1, $2, 'user', 'x')", [s2.id, ids.parent1])).error);
  check("cannot self-link to a student", !!(await as(ids.parent1, "insert into guardian_links values ($1, $2, 'x')", [s2.id, ids.parent1])).error);
  check("cannot edit report content", count(await as(ids.parent1, "update reports set content = '{\"x\":1}' where student_id = $1 returning id", [s1.id])) === 0);
  check("cannot change own role", !!(await as(ids.parent1, "update profiles set role = 'teacher' where id = $1", [ids.parent1])).error);
  check("cannot clear must_change_password or reactivate self", !!(await as(ids.parent1, "update profiles set is_active = true, must_change_password = false where id = $1", [ids.parent1])).error);
  check("cannot read parent_invites / parent_devices", !!(await as(ids.parent1, "select * from parent_invites")).error && !!(await as(ids.parent1, "select * from parent_devices")).error);
  check("cannot read audit_log", count(await as(ids.parent1, "select * from audit_log")) === 0);

  // ================= المعلم =================
  section = "teacher";
  check("sees only own students", count(await as(ids.teacherA, "select id from students")) === 2);
  check("other teacher in same school sees none of them", count(await as(ids.teacherA2, "select id from students")) === 0);
  check("cannot read another school's logs", count(await as(ids.teacherA, "select * from daily_logs where student_id = $1", [s3.id])) === 0);
  check("cannot edit another teacher's student", count(await as(ids.teacherB, "update students set full_name = 'x' where id = $1 returning id", [s1.id])) === 0);
  check("cannot create a student for another teacher", !!(await as(ids.teacherB, "insert into students (teacher_id, full_name, birth_date, need_type) values ($1, 'z', '2018-01-01', 'x')", [ids.teacherA])).error);
  check("cannot create a student in another school", !!(await as(ids.teacherA, "insert into students (teacher_id, school_id, full_name, birth_date, need_type) values ($1, $2, 'z', '2018-01-01', 'x')", [ids.teacherA, schoolB])).error);
  const created = await as<{ invite_code: string; school_id: string }>(ids.teacherA, "insert into students (teacher_id, full_name, birth_date, need_type) values ($1, 'جديد', '2019-01-01', 'أخرى') returning invite_code, school_id", [ids.teacherA]);
  check("creates a student in own school with an invite code", created.rows[0]?.school_id === schoolA && /^[A-Z2-9]{6}$/.test(created.rows[0]?.invite_code ?? ""), created.error ?? "");
  check("cannot move a student to another school", !!(await as(ids.teacherA, "update students set school_id = $2 where id = $1", [s1.id, schoolB])).error);
  check("sees parent responses for own students", count(await as(ids.teacherA, "select * from activity_responses")) === 1);
  check("cannot read the school list beyond own school", count(await as(ids.teacherA, "select id from schools")) === 1);
  check("cannot read chat messages", count(await as(ids.teacherA, "select * from chat_messages")) === 0);

  // ================= مدير المدرسة =================
  section = "school_admin";
  const adminProfiles = await as<{ id: string; role: string }>(ids.adminA, "select id, role from profiles");
  check("sees teachers and admins of own school only", adminProfiles.rows.every((r) => [ids.adminA, ids.teacherA, ids.teacherA2].includes(r.id)) && count(adminProfiles) === 3, adminProfiles.rows.map((r) => r.role).join(","));
  check("cannot see another school's teachers", count(await as(ids.adminA, "select id from profiles where id = $1", [ids.teacherB])) === 0);
  check("cannot see parents' profiles", count(await as(ids.adminA, "select id from profiles where role = 'parent'")) === 0);
  for (const t of ["students", "daily_logs", "reports", "chat_messages", "home_activities", "activity_responses", "patterns"]) {
    const r = await as(ids.adminA, `select * from ${t}`);
    check(`cannot read ${t} directly`, count(r) === 0 && !r.error, r.error ?? "");
  }
  const names = await as<{ full_name: string; need_type: string }>(ids.adminA, "select * from school_students()");
  check("school_students() returns own school's names + need only", count(names) === 3 && !Object.keys(names.rows[0] ?? {}).includes("health_notes"), names.rows.map((r) => r.full_name).join("، "));
  check("school_students() for admin B excludes school A", count(await as(ids.adminB, "select * from school_students()")) === 1);
  check("teacher cannot use school_students()", count(await as(ids.teacherA, "select * from school_students()")) === 0);
  check("sees own school only", count(await as(ids.adminA, "select id from schools")) === 1);
  check("cannot read audit_log", count(await as(ids.adminA, "select * from audit_log")) === 0);
  check("cannot write to students", !!(await as(ids.adminA, "insert into students (teacher_id, full_name, birth_date, need_type) values ($1, 'z', '2018-01-01', 'x')", [ids.teacherA])).error);

  // ================= المشرف الأعلى =================
  section = "super_admin";
  check("reads all schools", count(await as(ids.superAdmin, "select id from schools")) === 3);
  check("reads all profiles", count(await as(ids.superAdmin, "select id from profiles")) === users.length);
  check("reads audit_log", count(await as(ids.superAdmin, "select * from audit_log")) === 1);
  for (const t of ["students", "daily_logs", "reports", "chat_messages", "activity_responses"]) {
    check(`cannot read child content: ${t}`, count(await as(ids.superAdmin, `select * from ${t}`)) === 0);
  }
  check("cannot write schools directly (server only)", !!(await as(ids.superAdmin, "insert into schools (name) values ('x')")).error);

  // ================= الانضمام برمز الدعوة القديم + عزل المدارس =================
  section = "join";
  check("invalid code fails", (await as(ids.newParent, "select join_with_invite('ZZZZZZ', 'أم')")).error?.includes("invalid_invite_code") ?? false);
  check("teachers cannot join as guardians", !!(await as(ids.teacherB, "select join_with_invite($1, 'أب')", [s1.invite_code])).error);
  check("parent of school B cannot join a school A child", !!(await as(ids.parentB, "select join_with_invite($1, 'أب')", [s1.invite_code])).error);
  const good = await as(ids.newParent, "select join_with_invite($1, 'أم')", [s1.invite_code.toLowerCase()]);
  check("valid code in own school succeeds", good.error === null, good.error ?? "");
  check("after joining, parent sees exactly that child", count(await as(ids.newParent, "select id from students")) === 1);

  // ================= الإيقاف =================
  section = "deactivation";
  await db.query("update profiles set is_active = false where id = $1", [ids.teacherA]);
  await visible(ids.teacherA, 0, 0, "suspended teacher loses skills");
  await expectWrite("suspended teacher cannot record", record(ids.teacherA), "42501");
  check("deactivated teacher sees no students", count(await as(ids.teacherA, "select id from students")) === 0);
  check("deactivated teacher cannot write logs", !!(await as(ids.teacherA, "insert into daily_logs (student_id, teacher_id, learned_today, behavior_notes) values ($1, $2, 'a', 'b')", [s1.id, ids.teacherA])).error);
  await db.query("update profiles set is_active = true where id = $1", [ids.teacherA]);
  check("reactivated teacher sees students again", count(await as(ids.teacherA, "select id from students")) === 3);

  await db.query("update schools set is_active = false where id = $1", [schoolA]);
  await visible(ids.parent1, 0, 0, "suspended school loses skills");
  await expectWrite("suspended school cannot record", record(ids.parent1, homeRow), "42501");
  check("suspended school: teacher sees nothing", count(await as(ids.teacherA, "select id from students")) === 0);
  check("suspended school: parent sees nothing", count(await as(ids.parent1, "select id from students")) === 0);
  check("suspended school: admin gets no names", count(await as(ids.adminA, "select * from school_students()")) === 0);
  check("suspended school: other school unaffected", count(await as(ids.teacherB, "select id from students")) === 1);
  check("super admin still sees the suspended school", count(await as(ids.superAdmin, "select id from schools where id = $1", [schoolA])) === 1);
  await db.query("update schools set is_active = true where id = $1", [schoolA]);

  // ================= إحصاءات المدرسة ونقل الطلاب (0006) =================
  section = "school_stats";
  type Dash = { students: number; teachers: number; documented_days: number; documentation_rate: number | null; weekly: unknown[] } | null;
  const dash = async (uid: string, teacher: string | null = null) =>
    (await as<{ d: Dash }>(uid, "select school_dashboard($1) as d", [teacher])).rows[0]?.d ?? null;
  // سجل في يوم دراسي حديث (ضمن النافذة) لطالب في المدرسة أ
  // طلاب الاختبار بدأت متابعتهم قبل شهر (الافتراضي اليوم يُخرج الأيام السابقة من النافذة، وهو السلوك الصحيح)
  await db.query("update students set enrollment_date = current_date - 30");
  const recent = (await one<{ d: string }>("select max(d)::text as d from private.school_days(private.riyadh_today() - 7, private.riyadh_today() - 1) d"))!.d;
  await db.query("insert into daily_logs (student_id, teacher_id, log_date, learned_today, behavior_notes) values ($1, $2, $3, 'نص سري', 'نص سري')", [s2.id, ids.teacherA, recent]);

  const dA = await dash(ids.adminA);
  check("admin A dashboard: own school counts only", dA?.students === 3 && dA?.teachers === 2, JSON.stringify({ s: dA?.students, t: dA?.teachers }));
  check("admin A dashboard counts a documented recent day", (dA?.documented_days ?? 0) >= 1 && dA?.documentation_rate !== null);
  check("dashboard returns aggregates only (no text)", !JSON.stringify(dA).includes("نص سري") && !JSON.stringify(dA).includes("سري"));
  check("admin B dashboard: school B only", (await dash(ids.adminB))?.students === 1);
  check("teacher gets nothing from school_dashboard", (await dash(ids.teacherA)) === null);
  check("parent gets nothing from school_dashboard", (await dash(ids.parent1)) === null);
  check("super admin gets nothing from school_dashboard", (await dash(ids.superAdmin)) === null);
  check("admin A cannot get a school B teacher's dashboard", (await dash(ids.adminA, ids.teacherB)) === null);
  check("admin A can get own teacher's dashboard", (await dash(ids.adminA, ids.teacherA))?.students === 3);

  // 0009: أعداد المشرف الأعلى في جولة واحدة
  type Counts = { school_id: string; teachers: number; admins: number; students: number; logs7d: number };
  const ac = await as<Counts>(ids.superAdmin, "select * from admin_school_counts()");
  const acA = ac.rows.find((r) => r.school_id === schoolA);
  check("admin_school_counts: super admin gets every school", count(ac) === count(await as(ids.superAdmin, "select id from schools")));
  check("admin_school_counts: school A counts (3 students, 2 teachers, 1 admin, recent log)", acA?.students === 3 && acA?.teachers === 2 && acA?.admins === 1 && acA.logs7d >= 1, JSON.stringify(acA));
  check("admin_school_counts: numbers only (no text columns)", !JSON.stringify(ac.rows).includes("سري") && Object.keys(ac.rows[0] ?? {}).every((k) => k === "school_id" || typeof (ac.rows[0] as Record<string, unknown>)[k] === "number"));
  check("admin_school_counts: single school filter", count(await as(ids.superAdmin, "select * from admin_school_counts($1)", [schoolA])) === 1);
  for (const [who, uid] of [["school admin", ids.adminA], ["teacher", ids.teacherA], ["parent", ids.parent1]] as const)
    check(`admin_school_counts: ${who} gets no rows`, count(await as(uid, "select * from admin_school_counts()")) === 0);
  check("admin_school_counts: anon cannot execute", !!(await as(null, "select * from admin_school_counts()")).error);

  const tsA = await as<{ teacher_id: string }>(ids.adminA, "select * from school_teacher_stats()");
  check("school_teacher_stats: admin A sees own 2 teachers", count(tsA) === 2 && tsA.rows.every((r) => [ids.teacherA, ids.teacherA2].includes(r.teacher_id)));
  check("school_teacher_stats: admin B sees only school B", count(await as(ids.adminB, "select * from school_teacher_stats()")) === 1);
  check("school_teacher_stats: teacher gets no rows", count(await as(ids.teacherA, "select * from school_teacher_stats()")) === 0);
  check("school_teacher_stats: other school's teacher id → no rows", count(await as(ids.adminA, "select * from school_teacher_stats($1)", [ids.teacherB])) === 0);

  const ss = await as<Record<string, unknown>>(ids.adminA, "select * from school_students_status()");
  check("school_students_status: own school's 3 students", count(ss) === 3);
  check("school_students_status: no health notes or record text", !Object.keys(ss.rows[0] ?? {}).some((k) => /health|notes|learned|behavior/.test(k)) && !JSON.stringify(ss.rows).includes("سري"));
  check("school_students_status: teacher gets no rows", count(await as(ids.teacherA, "select * from school_students_status()")) === 0);
  check("admin still cannot read daily_logs directly", count(await as(ids.adminA, "select * from daily_logs")) === 0);

  section = "transfer";
  check("admin B cannot transfer school A students", !!(await as(ids.adminB, "select transfer_students($1, $2)", [ids.teacherA, ids.teacherA2])).error);
  check("teacher cannot call transfer_students", !!(await as(ids.teacherA, "select transfer_students($1, $2)", [ids.teacherA, ids.teacherA2])).error);
  check("cannot transfer to a teacher in another school", !!(await as(ids.adminA, "select transfer_students($1, $2)", [ids.teacherA, ids.teacherB])).error);
  check("teacher still cannot change teacher_id directly", count(await as(ids.teacherA, "update students set teacher_id = $2 where id = $1 returning id", [s1.id, ids.teacherA2])) === 0);
  await db.query("update profiles set is_active = false where id = $1", [ids.teacherA2]);
  check("cannot transfer to a suspended teacher", (await as(ids.adminA, "select transfer_students($1, $2)", [ids.teacherA, ids.teacherA2])).error?.includes("target_teacher_unavailable") ?? false);
  await db.query("update profiles set is_active = true where id = $1", [ids.teacherA2]);
  const moved = await as<{ n: number }>(ids.adminA, "select transfer_students($1, $2, $3) as n", [ids.teacherA, ids.teacherA2, [s1.id]]);
  check("admin A transfers one chosen student", moved.rows[0]?.n === 1, moved.error ?? "");
  await visible(ids.teacherA, 0, 0, "old teacher loses access");
  await expectWrite("old teacher cannot record", record(ids.teacherA), "42501");
  await visible(ids.teacherA2, 1, 0, "new teacher sees assignment without previous private text");
  await expectWrite("new teacher can record", record(ids.teacherA2, { observer_id: ids.teacherA2 }));
  check("receiving teacher now sees the student", count(await as(ids.teacherA2, "select id from students where id = $1", [s1.id])) === 1);
  check("previous teacher no longer sees the student", count(await as(ids.teacherA, "select id from students where id = $1", [s1.id])) === 0);
  check("receiving teacher sees the student's history", count(await as(ids.teacherA2, "select id from daily_logs where student_id = $1", [s1.id])) >= 1);
  const allMoved = await as<{ n: number }>(ids.adminA, "select transfer_students($1, $2) as n", [ids.teacherA, ids.teacherA2]);
  check("transfer all remaining students", allMoved.rows[0]?.n === 2 && count(await as(ids.teacherA, "select id from students")) === 0);
  check("transfer is recorded in audit_log", (await one<{ n: number }>("select count(*)::int n from audit_log where action = 'students.transfer'"))!.n === 2);

  // ================= روابط الدعوة والأجهزة (0007) =================
  section = "invites";
  const inv = (await one<{ id: string }>(
    "insert into parent_invites (school_id, student_id, kind, token_hash, expires_at) values ($1, $2, 'join', 'h1', now() + interval '7 days') returning id",
    [schoolA, s2.id],
  ))!;
  await db.query("insert into parent_devices (parent_id, device_hash, label) values ($1, 'd1', 'Android · Chrome')", [ids.parent1]);
  for (const [who, uid] of [["teacher", ids.teacherA], ["parent", ids.parent1], ["school admin", ids.adminA], ["super admin", ids.superAdmin]] as const) {
    check(`${who} cannot read parent_invites`, !!(await as(uid, "select * from parent_invites")).error);
    check(`${who} cannot read parent_devices`, !!(await as(uid, "select * from parent_devices")).error);
    check(`${who} cannot create or consume invites`, !!(await as(uid, "insert into parent_invites (school_id, student_id, kind, token_hash, expires_at) values ($1, $2, 'join', 'x', now())", [schoolA, s2.id])).error && !!(await as(uid, "update parent_invites set used_at = now() where id = $1", [inv.id])).error);
  }
  check("anonymous cannot read invites", !!(await as(null, "select * from parent_invites")).error);
  const dupDevice = await db.query("insert into parent_devices (parent_id, device_hash) values ($1, 'd1')", [ids.parent1]).then(() => null).catch((e: Error) => e.message);
  check("same device registered once per parent (unique)", !!dupDevice);
  const upsert = await db.query(
    "insert into parent_devices (parent_id, device_hash, label) values ($1, 'd1', 'x') on conflict (parent_id, device_hash) do update set last_seen = now() returning id",
    [ids.parent1],
  );
  check("device upsert updates last_seen instead of duplicating", upsert.rows.length === 1 && (await one<{ n: number }>("select count(*)::int n from parent_devices where parent_id = $1", [ids.parent1]))!.n === 1);
  // استهلاك ذري: شرط used_at is null يجعل المحاولة الثانية بلا أثر
  const first = await db.query("update parent_invites set used_at = now() where id = $1 and used_at is null and revoked_at is null and expires_at > now() returning id", [inv.id]);
  const second = await db.query("update parent_invites set used_at = now() where id = $1 and used_at is null and revoked_at is null and expires_at > now() returning id", [inv.id]);
  check("atomic redeem: first consumes, second gets nothing", first.rows.length === 1 && second.rows.length === 0);
  check("relogin invite requires a parent", !!(await db.query("insert into parent_invites (school_id, student_id, kind, token_hash, expires_at) values ($1, $2, 'relogin', 'h2', now())", [schoolA, s2.id]).then(() => null).catch((e: Error) => e.message)));

  // ================= مجهول الهوية =================
  section = "anon";
  for (const t of ["students", "schools", "profiles", "parent_invites"]) {
    const r = await as(null, `select * from ${t}`);
    check(`anonymous cannot read ${t}`, !!r.error || count(r) === 0);
  }

  section = "report";
  await as(ids.parent1, "select mark_report_read(id) from reports");
  const readAt = (await one<{ n: number }>("select count(*)::int n from reports where read_at is not null"))!.n;
  check("mark_report_read only marks the parent's own child's report", readAt === 1, `${readAt} marked`);

  console.log(failures ? `\n${failures} check(s) FAILED` : "\nAll RLS checks passed");
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
