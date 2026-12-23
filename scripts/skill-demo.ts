/**
 * بيانات عرض المهارات على Supabase محلي، أو على القاعدة الحالية عبر scripts/live-db.mjs بعد موافقة صريحة. يرفض أي عنوان آخر.
 * node --conditions=react-server --import tsx --env-file=<ملف بيئة محلي> scripts/skill-demo.ts [--baseline | --exact]
 *   بلا خيار: حسابات وطالب ومهارة دون ملاحظات.
 *   --baseline: بداية العرض. ينقص سامي ملاحظة المدرسة اليوم (2 من 2) ليكتمل 9/10 مقابل 3/10 في البيت.
 *     ليان ونوّاف طفلا الأسرة الثانية: الأولى أداؤها متقارب، والثاني بياناته قليلة.
 *   --core: حسابات وطلاب فقط، ويعمل على قاعدة بلا ترحيلات المهارات.
 *   --exact: خمسة أيام سابقة بالمجموع 9/10 و3/10.
 * كل تشغيل يعيد «مدرسة عرض الوكيل» إلى نقطة البداية، ولا يمس أي مدرسة أخرى.
 */
import { createClient } from "@supabase/supabase-js";
import { assertSafeTarget } from "./safe-target.mjs";
import { createAccount } from "../lib/accounts/create";
import { AGENT_DEMO, AGENT_DEMO_EMAILS } from "../lib/agent/demo-accounts";
import { catalogSkill } from "../lib/skills/catalog";
import { addDaysISO, todayISO } from "../lib/dates";

const help = catalogSkill("help")!;
const need = (name: string) => {
  const v = process.env[name];
  if (!v) throw new Error("Missing " + name);
  return v;
};
const url = need("NEXT_PUBLIC_SUPABASE_URL");
assertSafeTarget(url);
const db = createClient(url, need("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false, autoRefreshToken: false } });
const password = need("DEMO_PASSWORD");

async function ok<T>(label: string, p: PromiseLike<{ data: T; error: { message: string } | null }>) {
  const { data, error } = await p;
  if (error) throw new Error(label + ": " + error.message);
  return data;
}

/**
 * الحذف محصور في مدرسة عرض الوكيل ذات المعرّف الثابت. يتحقق من كل ما فيها قبل حذف أي صف،
 * ويرفض إن وجد حسابًا أو طالبًا لم ينشئه هذا السكربت، أو حساب عرض خارج هذه المدرسة.
 */
async function reset() {
  const { id, name } = AGENT_DEMO.school;
  const refuse = (why: string) => { throw new Error("Refusing to reset, nothing was changed: " + why); };
  const school = await ok("school", db.from("schools").select("id, name").eq("id", id).maybeSingle());
  if (school && school.name !== name) refuse("the demo school id belongs to another school");
  const people = (await ok("profiles", db.from("profiles").select("id, username").eq("school_id", id)))!;
  const users = await Promise.all(people.map(async p => {
    const { data, error } = await db.auth.admin.getUserById(p.id);
    if (error) throw error;
    return { id: p.id, email: data.user.email ?? "" };
  }));
  if (users.some(u => !AGENT_DEMO_EMAILS.includes(u.email))) refuse("an unknown account is in the demo school");
  const students = (await ok("students", db.from("students").select("id, teacher_id").eq("school_id", id)))!;
  const mine = new Set(users.map(u => u.id));
  if (students.some(s => !mine.has(s.teacher_id))) refuse("a student in the demo school has another teacher");
  const taken = await ok("usernames", db.from("profiles").select("id").in("username", ["agent.teacher", "agent.teacher2"]));
  if (taken!.some(p => !mine.has(p.id))) refuse("a demo username is used outside the demo school");

  const ids = students.map(s => s.id);
  // قاعدة بلا 0010–0012 (اختبار التوافق): لا جداول مهارات لحذفها
  const found = await db.from("student_skills").select("id").in("student_id", ids);
  if (found.error && found.error.code !== "PGRST205") throw new Error("skills: " + found.error.message);
  const skills = (found.data ?? []).map(s => s.id);
  for (const table of ["intervention_plans", "agent_runs", "skill_observations"]) {
    const { error } = await db.from(table).delete().in("student_skill_id", skills);
    // الجداول اللاحقة قد لا تكون موجودة في ترحيل أقدم
    if (error && error.code !== "PGRST205") throw new Error(table + ": " + error.message);
  }
  if (skills.length) await ok("skills", db.from("student_skills").delete().in("id", skills));
  await ok("students", db.from("students").delete().in("id", ids));
  for (const u of users) {
    const { error } = await db.auth.admin.deleteUser(u.id);
    if (error) throw error;
  }
}

async function main() {
  await reset();
  await ok("school", db.from("schools").upsert(AGENT_DEMO.school));
  const school = AGENT_DEMO.school.id;
  const account = (email: string, role: "teacher" | "parent", full_name: string, username: string | null = null) =>
    createAccount(db, { email, password, role, full_name, school_id: school, username });
  const [teacher, parent, , otherParent] = await Promise.all([
    account(AGENT_DEMO.teacher, "teacher", "المعلمة نورة", "agent.teacher"),
    account(AGENT_DEMO.parent, "parent", "أم سامي"),
    account(AGENT_DEMO.otherTeacher, "teacher", "معلمة أخرى", "agent.teacher2"),
    account(AGENT_DEMO.otherParent, "parent", "أم نوّاف"),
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
  const layan = await add("ليان", otherParent), nawaf = await add("نوّاف", otherParent);
  if (process.argv.includes("--core")) return console.log(JSON.stringify({ student: sami }));
  const assign = async (student_id: string) => (await ok("skill", db.from("student_skills").insert({
    student_id, skill_key: help.key, name: help.name.ar, definition: help.definition.ar, goal_percent: 80, school_place: "ركن اللعب", home_place: "غرفة الجلوس",
  }).select("id").single()))!.id as string;
  const skill = await assign(sami);

  // [مستقل، بعد تلميح] من فرصتين كل يوم
  const exact = process.argv.includes("--exact");
  const baseline = exact || process.argv.includes("--baseline");
  type Days = Record<"school" | "home", number[][]>;
  const history = (id: string, guardian: string, days: Days) => (["school", "home"] as const).flatMap(environment => days[environment].map(([independent, prompted], i) => ({
    student_skill_id: id, observer_id: environment === "school" ? teacher : guardian, request_id: crypto.randomUUID(),
    environment, status: "observed", opportunities: 2, independent, prompted, prompt_type: prompted ? "verbal" : null,
    context: "اللعب بالمكعبات", observed_on: addDaysISO(todayISO(), i - days[environment].length), simulated: true,
  })));
  const rows = !baseline ? [] : [
    ...history(skill, parent, { school: [[2, 0], [1, 1], [2, 0], [2, 0], ...(exact ? [[2, 0]] : [])], home: [[1, 1], [0, 1], [1, 1], [0, 1], [1, 1]] }),
    ...history(await assign(layan), otherParent, { school: [[2, 0], [1, 1], [2, 0], [2, 0]], home: [[2, 0], [2, 0], [1, 1], [2, 0]] }),
    ...history(await assign(nawaf), otherParent, { school: [[1, 1], [2, 0]], home: [[0, 2]] }),
  ];
  if (rows.length) await ok("observations", db.from("skill_observations").insert(rows));
  console.log(JSON.stringify({ student: sami, skill, observations: rows.length }));
}

main().catch(e => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
