/**
 * اختبار سياسات RLS محليًا على Postgres مضمّن (PGlite) دون لمس مشروع Supabase.
 * التشغيل: npm run test:rls
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

const db = new PGlite();
let failures = 0;

function check(name: string, ok: boolean, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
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

async function main() {
  await db.exec(read("supabase/tests/auth-stub.sql"));
  for (const f of readdirSync(join(root, "supabase/migrations")).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(read(`supabase/migrations/${f}`));
  }

  // ---- بيانات الاختبار (بصلاحيات المالك) ----
  const ids = {
    teacherA: "00000000-0000-0000-0000-00000000000a",
    teacherB: "00000000-0000-0000-0000-00000000000b",
    parent1: "00000000-0000-0000-0000-000000000001",
    parent2: "00000000-0000-0000-0000-000000000002",
    newParent: "00000000-0000-0000-0000-000000000003",
  };
  const users: [string, string, string][] = [
    [ids.teacherA, "teacher", "معلمة أ"],
    [ids.teacherB, "teacher", "معلم ب"],
    [ids.parent1, "parent", "ولي أمر 1"],
    [ids.parent2, "parent", "ولي أمر 2"],
    [ids.newParent, "parent", "ولي أمر جديد"],
  ];
  for (const [id, role, name] of users) {
    await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [
      id,
      `${id}@test`,
      JSON.stringify({ role, full_name: name }),
    ]);
  }

  const s1 = (await db.query<{ id: string; invite_code: string }>(
    "insert into students (teacher_id, full_name, birth_date, need_type) values ($1, 'طالب 1', '2018-01-01', 'توحد') returning id, invite_code",
    [ids.teacherA],
  )).rows[0];
  const s2 = (await db.query<{ id: string }>(
    "insert into students (teacher_id, full_name, birth_date, need_type) values ($1, 'طالب 2', '2017-05-05', 'تأخر نطق') returning id",
    [ids.teacherA],
  )).rows[0];
  const s3 = (await db.query<{ id: string }>(
    "insert into students (teacher_id, full_name, birth_date, need_type) values ($1, 'طالب 3', '2016-03-03', 'صعوبات تعلم') returning id",
    [ids.teacherB],
  )).rows[0];

  await db.query("insert into guardian_links values ($1, $2, 'أم')", [s1.id, ids.parent1]);
  await db.query("insert into guardian_links values ($1, $2, 'أب')", [s2.id, ids.parent2]);

  for (const s of [s1, s2]) {
    const log = (await db.query<{ id: string }>(
      "insert into daily_logs (student_id, teacher_id, learned_today, behavior_notes) values ($1, $2, 'x', 'y') returning id",
      [s.id, ids.teacherA],
    )).rows[0];
    const act = (await db.query<{ id: string }>(
      "insert into home_activities (log_id, student_id, title, instructions) values ($1, $2, 'نشاط', 'خطوات') returning id",
      [log.id, s.id],
    )).rows[0];
    await db.query("insert into reports (log_id, student_id, content, source) values ($1, $2, '{}', 'fallback')", [log.id, s.id]);
    await db.query(
      `insert into patterns (student_id, scope, category, title, description, evidence, status)
       values ($1, 'weekly', 'strength', 'معتمد', 'd', '[]', 'approved'),
              ($1, 'weekly', 'behavior', 'معلّق', 'd', '[]', 'pending')`,
      [s.id],
    );
    (s as { act?: string }).act = act.id;
  }
  const s2act = (s2 as { act?: string }).act!;
  const s1act = (s1 as { act?: string }).act!;

  // ---- التحقق من إنشاء الملفات الشخصية ----
  const roles = (await db.query<{ role: string }>("select role from profiles where id = $1", [ids.teacherA])).rows;
  check("trigger creates profile with role from signup metadata", roles[0]?.role === "teacher");

  // ---- سيناريو الخصوصية: ولي أمر يحاول قراءة طالب غير طفله ----
  const p1Students = await as<{ id: string }>(ids.parent1, "select id from students");
  check("parent sees only their own child", p1Students.rows.length === 1 && p1Students.rows[0].id === s1.id,
    `${p1Students.rows.length} row(s)`);

  const direct = await as(ids.parent1, "select * from students where id = $1", [s2.id]);
  check("parent direct read of another student by id → nothing", direct.rows.length === 0);

  for (const t of ["daily_logs", "home_activities", "reports", "patterns"]) {
    const r = await as(ids.parent1, `select * from ${t} where student_id = $1`, [s2.id]);
    check(`parent cannot read another child's ${t}`, r.rows.length === 0 && !r.error, r.error ?? "");
  }

  const pendingVisible = await as<{ title: string }>(ids.parent1, "select title from patterns");
  check("parent sees only approved patterns", pendingVisible.rows.length === 1 && pendingVisible.rows[0].title === "معتمد");

  const respOther = await as(ids.parent1,
    "insert into activity_responses (activity_id, parent_id, status) values ($1, $2, 'done')", [s2act, ids.parent1]);
  check("parent cannot respond to another child's activity", respOther.error !== null);

  const respOwn = await as(ids.parent1,
    "insert into activity_responses (activity_id, parent_id, status, reasons) values ($1, $2, 'partial', '{ضيق الوقت}')",
    [s1act, ids.parent1]);
  check("parent can respond to own child's activity", respOwn.error === null, respOwn.error ?? "");

  const spoof = await as(ids.parent2,
    "insert into activity_responses (activity_id, parent_id, status) values ($1, $2, 'done')", [s2act, ids.parent1]);
  check("parent cannot respond impersonating another parent", spoof.error !== null);

  const chatOther = await as(ids.parent1,
    "insert into chat_messages (student_id, parent_id, role, content) values ($1, $2, 'user', 'hi')", [s2.id, ids.parent1]);
  check("parent cannot post chat about another child", chatOther.error !== null);

  const linkSelf = await as(ids.parent1, "insert into guardian_links values ($1, $2, 'x')", [s2.id, ids.parent1]);
  check("parent cannot self-link to a student without invite code", linkSelf.error !== null);

  const updReport = await as(ids.parent1, "update reports set content = '{\"x\":1}' where student_id = $1 returning id", [s1.id]);
  check("parent cannot edit report content", updReport.rows.length === 0);

  const roleEsc = await as(ids.parent1, "update profiles set role = 'teacher' where id = $1", [ids.parent1]);
  check("parent cannot change their own role", roleEsc.error !== null);

  // ---- المعلم ----
  const tA = await as<{ id: string }>(ids.teacherA, "select id from students");
  check("teacher sees only own students", tA.rows.length === 2);
  const tBs = await as<{ id: string }>(ids.teacherB, "select id from students");
  check("other teacher sees only their own student", tBs.rows.length === 1 && tBs.rows[0].id === s3.id);
  const tB = await as(ids.teacherB, "select * from daily_logs where student_id = $1", [s1.id]);
  check("teacher cannot read another teacher's student logs", tB.rows.length === 0);
  const steal = await as(ids.teacherB, "update students set full_name = 'x' where id = $1 returning id", [s1.id]);
  check("teacher cannot edit another teacher's student", steal.rows.length === 0);
  const tInsertOther = await as(ids.teacherB,
    "insert into students (teacher_id, full_name, birth_date, need_type) values ($1, 'z', '2018-01-01', 'x')", [ids.teacherA]);
  check("teacher cannot create a student for another teacher", tInsertOther.error !== null);
  const parentCreates = await as(ids.parent1,
    "insert into students (teacher_id, full_name, birth_date, need_type) values ($1, 'z', '2018-01-01', 'x')", [ids.parent1]);
  check("parent cannot create students", parentCreates.error !== null);
  const tNew = await as<{ invite_code: string }>(ids.teacherA,
    "insert into students (teacher_id, full_name, birth_date, need_type) values ($1, 'جديد', '2019-01-01', 'أخرى') returning invite_code",
    [ids.teacherA]);
  check("teacher creates student and gets a 6-char invite code", /^[A-Z2-9]{6}$/.test(tNew.rows[0]?.invite_code ?? ""), tNew.error ?? "");
  const tSeesResp = await as(ids.teacherA, "select * from activity_responses");
  check("teacher sees parent responses for own students", tSeesResp.rows.length === 1);

  // ---- الانضمام برمز الدعوة ----
  const bad = await as(ids.newParent, "select join_with_invite('ZZZZZZ', 'أم')");
  check("join with invalid code fails", bad.error?.includes("invalid_invite_code") ?? false);
  const teacherJoin = await as(ids.teacherB, "select join_with_invite($1, 'أب')", [s1.invite_code]);
  check("teachers cannot join as guardians", teacherJoin.error !== null);
  const good = await as(ids.newParent, "select join_with_invite($1, 'أم')", [s1.invite_code.toLowerCase()]);
  check("join with valid code (case-insensitive) succeeds", good.error === null, good.error ?? "");
  const after = await as(ids.newParent, "select id from students");
  check("after joining, parent sees exactly that child", after.rows.length === 1);

  // ---- مجهول الهوية ----
  const anonRead = await as(null, "select * from students");
  check("anonymous users cannot read students", anonRead.error !== null || anonRead.rows.length === 0);

  // ---- تحديد القراءة ----
  await as(ids.parent1, "select mark_report_read(id) from reports");
  const readAt = (await db.query<{ n: number }>("select count(*)::int n from reports where read_at is not null")).rows[0].n;
  check("mark_report_read only marks the parent's own child's report", readAt === 1, `${readAt} marked`);

  console.log(failures ? `\n${failures} check(s) FAILED` : "\nAll RLS checks passed");
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
