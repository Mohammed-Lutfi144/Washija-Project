// Run with Node 24: node --experimental-test-module-mocks --conditions=react-server --import tsx scripts/test-skill-action.mjs
// Exercise the real action, role guard and migrations. Only Next request APIs and
// the Supabase transport are replaced. No environment file or network is used.
import assert from "node:assert/strict";
import { mock } from "node:test";
import { createRequire } from "node:module";
import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const load = createRequire(import.meta.url);
const db = new PGlite();
const id = () => crypto.randomUUID();
const teacher = id(), parent = id(), other = id(), student = id(), school = id(), skill = id();
const read = path => readFileSync("supabase/" + path, "utf8");
await db.exec(read("tests/auth-stub.sql"));
for (const name of readdirSync("supabase/migrations").filter(f => f.endsWith(".sql")).sort()) {
  await db.exec(read("migrations/" + name));
}
await db.query("insert into schools(id,name) values ($1,'اختبار')", [school]);
for (const [uid, role, username] of [[teacher,"teacher","teacher.a"],[parent,"parent",null],[other,"teacher","teacher.b"]]) {
  await db.query("insert into auth.users(id,email,raw_app_meta_data) values ($1,$2,$3)", [
    uid, uid + "@example.invalid", JSON.stringify({ role, username, full_name: "اختبار", school_id: school, must_change_password: false }),
  ]);
}
await db.query("insert into students(id,teacher_id,full_name,birth_date,need_type) values ($1,$2,'سامي','2019-01-01','تجريبي')", [student,teacher]);
await db.query("insert into guardian_links(student_id,parent_id,relation) values ($1,$2,'أم')", [student,parent]);
await db.query("insert into student_skills(id,student_id,skill_key,name,definition) values ($1,$2,'help','طلب المساعدة','أثناء اللعب')", [skill,student]);

let actor = teacher, clients = 0, failure = "", writes = 0;
const refreshed = [], runs = [];
let started = true;
const unexpected = [];
// Each operation gets the caller's RLS context, including concurrent requests.
function query(uid, sql, args) {
  return db.transaction(async tx => {
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [uid]);
    await tx.exec("set local role authenticated");
    return (await tx.query(sql, args)).rows;
  });
}
function column(name) {
  if (!/^[a-z_]+$/.test(name)) throw Error("Unexpected column");
  return name;
}
function client() {
  clients++;
  const uid = actor;
  return {
    auth: { getClaims: async () => ({ data: uid ? { claims: { sub: uid } } : null }) },
    from(table) {
      if (!["profiles", "student_skills", "skill_observations"].includes(table)) {
        unexpected.push(table);
        throw Error("Unexpected dependency");
      }
      const filters = [], args = [];
      return {
        select() { return this; },
        eq(key, val) {
          filters.push(column(key) + " = $" + args.push(val));
          return this;
        },
        async maybeSingle() {
          const rows = await query(uid, "select * from " + table + " where " + filters.join(" and "), args);
          const data = rows[0] ?? null;
          if (data && table === "profiles") data.schools = { is_active: true };
          if (data && table === "skill_observations") {
            for (const k of ["opportunities","independent","prompted"]) data[k] = Number(data[k]);
          }
          return { data, error: null };
        },
        async insert(row) {
          writes++;
          if (failure === "network") throw Error("private connection details");
          if (failure) return { error: { code: failure, message: "private database details" } };
          const keys = Object.keys(row).map(column);
          try {
            await query(uid, "insert into " + table + " (" + keys.join() + ") values (" +
              keys.map((_, i) => "$" + (i+1)).join() + ")", Object.values(row));
            return { error: null };
          } catch (error) {
            if (error.code !== "23505") unexpected.push(error.code);
            return { error: { code: error.code } };
          }
        },
      };
    },
  };
}

mock.module("../lib/supabase/server.ts", { namedExports: { createClient: client } });
mock.module("../lib/agent/trigger.ts", { namedExports: { triggerAgent: async (...args) => { runs.push(args[3] + args[4]); return { runId: "run", limited: false, started }; } } });
mock.module("next/headers", { namedExports: { headers: async () => new Headers() } });
mock.module("next/navigation", { namedExports: { redirect: path => { throw Error("redirect " + path); } } });
mock.module("next/cache", { namedExports: { revalidatePath: path => refreshed.push(path) } });
const { saveSkillObservation: save } = load("../app/actions/skill-observations.ts");
const { todayISO } = load("../lib/dates.ts");
const input = {
  studentSkillId: skill, requestId: id(), context: "لعب", note: "مثال", status: "observed",
  opportunities: 10, independent: 9, prompted: 1, promptType: "verbal",
};
const rows = async () => (await db.query("select *, observed_on::text as day from skill_observations")).rows;
process.env.ENABLE_SKILL_AGENT = "false";
assert.equal((await save(input)).ok, false);
assert.equal(clients, 0);
delete process.env.ENABLE_SKILL_AGENT; // مفعّل دون متغير
actor = null;
await assert.rejects(save(input), /redirect \/login/);
actor = other;
assert.equal((await save(input)).ok, false);
actor = teacher;
for (const patch of [
  { observer_id: parent }, { observerId: parent }, { role: "parent" }, { environment: "home" },
  { opportunities: "" }, { independent: null }, { independent: 10 }, { prompted: -1 },
  { status: "unobserved" }, { promptType: null }, { context: " " }, { note: "ن".repeat(501) },
  { requestId: "bad" }, { studentSkillId: id() },
]) assert.equal((await save({ ...input, ...patch })).ok, false);
await db.exec("update student_skills set is_active=false");
assert.equal((await save(input)).ok, false);
await db.exec("update student_skills set is_active=true");
assert.equal(writes, 0);
for (failure of ["network","42501","23505"]) {
  const result = await save(input);
  assert.equal(result.ok, false);
  assert(!result.message.includes("private"));
}
failure = "";
assert.equal(refreshed.length, 0);
assert.equal((await rows()).length, 0);
const concurrent = await Promise.all([save(input), save(input)]);
assert(concurrent.every(r => r.ok));
assert((await save(input)).ok);
assert((await save({ ...input, note: "تغيير" })).conflict);
const saved = await rows();
assert.equal(saved.length, 1);
assert.equal(saved[0].observer_id, teacher);
assert.equal(saved[0].environment, "school");
assert.equal(saved[0].day, todayISO());
assert.equal(refreshed[0], "/teacher/agent/" + student);
actor = parent;
assert((await save({ ...input, requestId: id(), independent: 3, prompted: 5 })).ok);
assert.equal(refreshed.at(-1), "/parent/skill");
for (const status of ["unobserved","no_opportunity"]) {
  assert((await save({ ...input, requestId: id(), status, opportunities: 0, independent: 0, prompted: 0, promptType: null })).ok);
}
const all = await rows();
assert.equal(all.length, 4);
assert.equal(all.filter(r => r.environment === "home" && r.observer_id === parent).length, 3);
// الوكيل لم يبدأ: الملاحظة محفوظة، والرد يقول ذلك، وإعادة الطلب نفسه لا تكررها
started = false;
const idle = { ...input, requestId: id(), independent: 3, prompted: 5 };
assert.equal((await save(idle)).code, "agentIdle");
started = true;
assert.equal((await save(idle)).code, "saved");
assert.equal((await rows()).length, 5);
assert.deepEqual(unexpected, []);
assert.equal(new Set(runs).size, 5); // حدث واحد لكل ملاحظة محفوظة
await db.close();
console.log("Action + PGlite passed: auth, validation, RLS, concurrent replay, conflict, independent saves, errors and disabled feature");
