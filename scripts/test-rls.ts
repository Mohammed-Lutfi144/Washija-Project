/**
 * اختبار سياسات RLS محليًا على Postgres مضمّن (PGlite) دون لمس مشروع Supabase.
 * يطبّق كل الهجرات بالترتيب، ثم يختبر الأدوار الأربعة وعزل المدارس.
 * التشغيل: npm run test:rls
 */
import { readdirSync, readFileSync } from "node:fs";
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
    return { rows: [] as T[], error: (e as Error).message };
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
  check("deactivated teacher sees no students", count(await as(ids.teacherA, "select id from students")) === 0);
  check("deactivated teacher cannot write logs", !!(await as(ids.teacherA, "insert into daily_logs (student_id, teacher_id, learned_today, behavior_notes) values ($1, $2, 'a', 'b')", [s1.id, ids.teacherA])).error);
  await db.query("update profiles set is_active = true where id = $1", [ids.teacherA]);
  check("reactivated teacher sees students again", count(await as(ids.teacherA, "select id from students")) === 3);

  await db.query("update schools set is_active = false where id = $1", [schoolA]);
  check("suspended school: teacher sees nothing", count(await as(ids.teacherA, "select id from students")) === 0);
  check("suspended school: parent sees nothing", count(await as(ids.parent1, "select id from students")) === 0);
  check("suspended school: admin gets no names", count(await as(ids.adminA, "select * from school_students()")) === 0);
  check("suspended school: other school unaffected", count(await as(ids.teacherB, "select id from students")) === 1);
  check("super admin still sees the suspended school", count(await as(ids.superAdmin, "select id from schools where id = $1", [schoolA])) === 1);
  await db.query("update schools set is_active = true where id = $1", [schoolA]);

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
