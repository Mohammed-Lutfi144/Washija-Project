/**
 * بيانات عرض المهارات على Supabase محلي فقط. يرفض أي عنوان غير محلي.
 * node --conditions=react-server --import tsx --env-file=<ملف بيئة محلي> scripts/skill-demo.ts [--baseline | --exact]
 *   بلا خيار: حسابات وطالب ومهارة دون ملاحظات.
 *   --baseline: أربعة أيام سابقة. تسجيل 2/2 في المدرسة و1 مستقل + 1 بعد تلميح في البيت اليوم يكمل 9/10 و3/10.
 *   --core: حسابات وطلاب فقط، ويعمل على قاعدة بلا ترحيلات المهارات.
 *   --exact: خمسة أيام سابقة بالمجموع 9/10 و3/10.
 * كل تشغيل يعيد «مدرسة عرض المهارات» إلى نقطة البداية، ولا يمس أي مدرسة أخرى.
 */
import { createClient } from "@supabase/supabase-js";
import { createAccount } from "../lib/accounts/create";
import { usernameToEmail } from "../lib/accounts/username";
import { target } from "../lib/agent/demo-data";
import { addDaysISO, todayISO } from "../lib/dates";

const SCHOOL = "مدرسة عرض المهارات";
const need = (name: string) => {
  const v = process.env[name];
  if (!v) throw new Error("Missing " + name);
  return v;
};
const url = need("NEXT_PUBLIC_SUPABASE_URL");
if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) {
  console.error("Refusing to run: Supabase URL is not local");
  process.exit(1);
}
const db = createClient(url, need("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false, autoRefreshToken: false } });
const password = need("DEMO_PASSWORD");

async function ok<T>(label: string, p: PromiseLike<{ data: T; error: { message: string } | null }>) {
  const { data, error } = await p;
  if (error) throw new Error(label + ": " + error.message);
  return data;
}

async function reset() {
  const schools = await ok("schools", db.from("schools").select("id").eq("name", SCHOOL));
  for (const { id } of schools ?? []) {
    const students = (await ok("students", db.from("students").select("id").eq("school_id", id)))!.map(s => s.id);
    // قاعدة بلا 0010–0012 (اختبار التوافق): لا جداول مهارات لحذفها
    const found = await db.from("student_skills").select("id").in("student_id", students);
    if (found.error && found.error.code !== "PGRST205") throw new Error("skills: " + found.error.message);
    const skills = (found.data ?? []).map(s => s.id);
    for (const table of ["intervention_plans", "agent_runs", "skill_observations"]) {
      const { error } = await db.from(table).delete().in("student_skill_id", skills);
      // الجداول اللاحقة قد لا تكون موجودة في ترحيل أقدم
      if (error && error.code !== "PGRST205") throw new Error(table + ": " + error.message);
    }
    if (skills.length) await ok("skills", db.from("student_skills").delete().in("id", skills));
    await ok("students", db.from("students").delete().in("id", students));
    const people = await ok("profiles", db.from("profiles").select("id").eq("school_id", id));
    for (const p of people ?? []) {
      const { error } = await db.auth.admin.deleteUser(p.id);
      if (error) throw error;
    }
    await ok("school", db.from("schools").delete().eq("id", id));
  }
}

async function main() {
  await reset();
  const school = (await ok("school", db.from("schools").insert({ name: SCHOOL, city: "الرياض" }).select("id").single()))!.id;
  const account = (email: string, role: "teacher" | "parent", full_name: string, username: string | null = null) =>
    createAccount(db, { email, password, role, full_name, school_id: school, username });
  const [teacher, parent, , otherParent] = await Promise.all([
    account(usernameToEmail("demo.teacher"), "teacher", "المعلمة نورة", "demo.teacher"),
    account("parent1@demo.washeeja", "parent", "أم سامي"),
    account(usernameToEmail("other.teacher"), "teacher", "معلمة أخرى", "other.teacher"),
    account("parent2@demo.washeeja", "parent", "ولي أمر آخر"),
  ]);
  const add = async (full_name: string, guardian: string) => {
    const s = (await ok("student", db.from("students").insert({
      teacher_id: teacher, full_name, birth_date: "2019-03-01", need_type: "توحد", communication_mode: "جزئي",
      strengths: "يحب البناء", interests: "المكعبات",
    }).select("id").single()))!.id;
    await ok("link", db.from("guardian_links").insert({ student_id: s, parent_id: guardian, relation: "أم" }));
    return s;
  };
  const sami = await add("سامي", parent);
  await add("ليان", otherParent);
  if (process.argv.includes("--core")) return console.log(JSON.stringify({ student: sami }));
  const skill = (await ok("skill", db.from("student_skills").insert({
    student_id: sami, skill_key: target.skill.id, name: target.skill.name, definition: target.skill.definition,
  }).select("id").single()))!.id;

  // [مستقل، بعد تلميح] من فرصتين كل يوم
  const exact = process.argv.includes("--exact");
  const days = exact || process.argv.includes("--baseline") ? {
    school: [[2, 0], [1, 1], [2, 0], [2, 0], ...(exact ? [[2, 0]] : [])],
    home: [[1, 1], [0, 1], [1, 1], [0, 1], ...(exact ? [[1, 1]] : [])],
  } : { school: [], home: [] };
  const rows = (["school", "home"] as const).flatMap(environment => days[environment].map(([independent, prompted], i) => ({
    student_skill_id: skill, observer_id: environment === "school" ? teacher : parent, request_id: crypto.randomUUID(),
    environment, status: "observed", opportunities: 2, independent, prompted, prompt_type: prompted ? "verbal" : null,
    context: "اللعب بالمكعبات", observed_on: addDaysISO(todayISO(), i - days[environment].length), simulated: true,
  })));
  if (rows.length) await ok("observations", db.from("skill_observations").insert(rows));
  console.log(JSON.stringify({ student: sami, skill, observations: rows.length }));
}

main().catch(e => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
