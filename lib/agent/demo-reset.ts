import "server-only";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AUTH_EMAIL_DOMAIN } from "../accounts/username";
import { addDaysISO, todayISO } from "../dates";
import { catalogSkill } from "../skills/catalog";
import { AGENT_DEMO, AGENT_DEMO_EMAILS } from "./demo-accounts";

/**
 * بداية عرض الوكيل. يستخدمها زر «ابدأ العرض من جديد» والمهمة اليومية وscripts/skill-demo.ts.
 * كل حذف محصور في طلاب المدرسة ذات المعرّف الثابت. الحسابات لا تُمس، والمعرّفات ثابتة، فتبقى الصفحات المفتوحة تعمل بعد الإعادة.
 */
export type DemoStart = "core" | "empty" | "baseline" | "exact";
export const RESET_COOLDOWN_S = 60;
const SCHOOL = AGENT_DEMO.school.id;
/** معرّف ثابت من نص: القاعدة نفسها تمنع تكرار الصف. */
export const fixedId = (text: string) => {
  const h = createHash("sha256").update("agent-demo:" + text).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

type Days = Record<"school" | "home", [independent: number, prompted: number][]>;
/** [مستقل، بعد تلميح] من فرصتين كل يوم. ينقص سامي ملاحظة المدرسة اليوم (2 من 2) ليكتمل 9/10 مقابل 3/10. */
const CHILDREN: { key: string; name: string; guardian: "parent" | "otherParent"; days: Days }[] = [
  { key: "sami", name: "سامي", guardian: "parent", days: { school: [[2, 0], [1, 1], [2, 0], [2, 0]], home: [[1, 1], [0, 1], [1, 1], [0, 1], [1, 1]] } },
  { key: "layan", name: "ليان", guardian: "otherParent", days: { school: [[2, 0], [1, 1], [2, 0], [2, 0]], home: [[2, 0], [2, 0], [1, 1], [2, 0]] } },
  { key: "nawaf", name: "نوّاف", guardian: "otherParent", days: { school: [[1, 1], [2, 0]], home: [[0, 2]] } },
];
const student = (key: string) => fixedId("student:" + key), skill = (key: string) => fixedId("skill:" + key);

type Result<T> = PromiseLike<{ data: T; error: { message: string; code?: string } | null }>;
async function ok<T>(label: string, query: Result<T>): Promise<T> {
  const { data, error } = await query;
  if (error) throw Object.assign(new Error(`${label}: ${error.message}`), { code: error.code });
  return data;
}
const refuse = (why: string): never => { throw new Error("Refusing to reset, nothing was changed: " + why); };

/** حسابات العرض الأربعة بمعرّفاتها. يرفض أي وضع لا يشبه مدرسة العرض قبل تغيير أي صف. */
export async function demoPeople(db: SupabaseClient): Promise<Map<string, string>> {
  const school = await ok("school", db.from("schools").select("name").eq("id", SCHOOL).maybeSingle<{ name: string }>());
  if (school && school.name !== AGENT_DEMO.school.name) refuse("the demo school id belongs to another school");
  const profiles = (await ok("profiles", db.from("profiles").select("id").eq("school_id", SCHOOL)))!;
  const users = await Promise.all(profiles.map(async p => {
    const { data, error } = await db.auth.admin.getUserById(p.id);
    if (error) throw error;
    return { id: p.id as string, email: data.user.email ?? "" };
  }));
  // زائر جرّب رابط دعوة من حساب المعلمة: حساب أسرة بلا كلمة مرور. لا يُحذف، ويفقد ارتباطه بالطفل فقط
  const invited = (email: string) => /^parent\.[0-9a-f-]{36}$/.test(email.replace("@" + AUTH_EMAIL_DOMAIN, ""));
  if (users.some(u => !AGENT_DEMO_EMAILS.includes(u.email) && !invited(u.email))) refuse("an unknown account is in the demo school");
  const known = new Set(users.map(u => u.id));
  const students = (await ok("students", db.from("students").select("teacher_id").eq("school_id", SCHOOL)))!;
  if (students.some(s => !known.has(s.teacher_id))) refuse("a student in the demo school has another teacher");
  const taken = (await ok("usernames", db.from("profiles").select("id").in("username", ["agent.teacher", "agent.teacher2"])))!;
  if (taken.some(p => !known.has(p.id))) refuse("a demo username is used outside the demo school");
  return new Map(users.map(u => [u.email, u.id]));
}

/** حذف كل طلاب مدرسة العرض وسجلاتهم، أو ما ليس من البداية فقط (keep). */
export async function clearDemoStudents(db: SupabaseClient, keep: string[] = []) {
  const all = (await ok("students", db.from("students").select("id").eq("school_id", SCHOOL)))!.map(s => s.id as string);
  const extra = all.filter(id => !keep.includes(id));
  if (!extra.length) return;
  await clearRecords(db, extra, []);
  await ok("students", db.from("students").delete().in("id", extra));
}

/** سجلات المهارات تمنع حذف الطالب، فتُحذف أولًا. قاعدة بلا 0010–0012 لا جداول فيها لحذفها. */
async function clearRecords(db: SupabaseClient, students: string[], keepSkills: string[]) {
  const found = await db.from("student_skills").select("id").in("student_id", students);
  if (found.error?.code === "PGRST205") return;
  if (found.error) throw new Error("skills: " + found.error.message);
  const skills = found.data.map(s => s.id as string).filter(id => !keepSkills.includes(id));
  if (!skills.length) return;
  await clearRuns(db, skills);
  await ok("observations", db.from("skill_observations").delete().in("student_skill_id", skills));
  await ok("skills", db.from("student_skills").delete().in("id", skills));
}

async function clearRuns(db: SupabaseClient, skills: string[]) {
  for (let attempt = 1; ; attempt++) {
    await ok("plans", db.from("intervention_plans").delete().in("student_skill_id", skills));
    const { error } = await db.from("agent_runs").delete().in("student_skill_id", skills);
    if (!error) return;
    // تشغيل جارٍ حفظ مسودته بين الحذفين
    if (error.code !== "23503" || attempt === 3) throw new Error("runs: " + error.message);
  }
}

/** يعيد مدرسة العرض إلى البداية. التشغيلات والخطط تُحذف أخيرًا، فلا تتحدّث صفحة مفتوحة قبل أن تكتمل البيانات. */
export async function resetDemo(db: SupabaseClient, start: DemoStart = "baseline"): Promise<{ student: string; skill: string; observations: number }> {
  const people = await demoPeople(db);
  const id = (email: string) => people.get(email) ?? refuse("a demo account is missing");
  const teacher = id(AGENT_DEMO.teacher), guardians = { parent: id(AGENT_DEMO.parent), otherParent: id(AGENT_DEMO.otherParent) };
  const students = CHILDREN.map(c => student(c.key)), skills = CHILDREN.map(c => skill(c.key));
  const done = { student: students[0], skill: skills[0], observations: 0 };

  await clearDemoStudents(db, students);
  await ok("students", db.from("students").upsert(CHILDREN.map(c => ({
    id: student(c.key), school_id: SCHOOL, teacher_id: teacher, full_name: c.name, birth_date: "2019-03-01", need_type: "توحد", communication_mode: "جزئي",
    strengths: "يحب البناء", interests: "المكعبات", gender: null, need_level: null, iep_goals: [], triggers: null, sensory_notes: null, health_notes: null,
  }))));
  await ok("links", db.from("guardian_links").upsert(CHILDREN.map(c => ({ student_id: student(c.key), parent_id: guardians[c.guardian], relation: "أم" }))));
  await Promise.all([
    ...CHILDREN.map(c => ok("links", db.from("guardian_links").delete().eq("student_id", student(c.key)).neq("parent_id", guardians[c.guardian]))),
    // ما قد يضيفه زائر من بقية صفحات المعلم والأسرة
    ...["daily_logs", "home_activities", "reports", "patterns", "pattern_runs", "alerts", "chat_messages", "parent_invites"].map(table => ok(table, db.from(table).delete().in("student_id", students))),
  ]);
  if (start === "core") return done;

  const baseline = start !== "empty", help = catalogSkill("help")!;
  // سامي وحده له مهارة دون خيار البداية
  const active = baseline ? skills : skills.slice(0, 1);
  await clearRecords(db, students, active);
  const rows = CHILDREN.filter(c => active.includes(skill(c.key))).map(c => ({
    id: skill(c.key), student_id: student(c.key), skill_key: help.key, name: help.name.ar, definition: help.definition.ar,
    is_active: true, goal_percent: 80, school_place: "ركن اللعب", home_place: "غرفة الجلوس",
  }));
  const saved = await db.from("student_skills").upsert(rows);
  if (saved.error) {
    // تغيّر نص المهارة في القائمة بعد نشر جديد: التعريف لا يُعدَّل، فيُنشأ من جديد
    if (saved.error.code !== "23514") throw new Error("skills: " + saved.error.message);
    await clearRecords(db, students, []);
    await ok("skills", db.from("student_skills").insert(rows));
  }

  const observations = !baseline ? [] : CHILDREN.flatMap(c => (["school", "home"] as const).flatMap(environment => {
    const days = start === "exact" && c.key === "sami" && environment === "school" ? [...c.days.school, [2, 0] as [number, number]] : c.days[environment];
    return days.map(([independent, prompted], i) => ({
      id: fixedId(`observation:${c.key}:${environment}:${i}`), request_id: fixedId(`request:${c.key}:${environment}:${i}`),
      student_skill_id: skill(c.key), observer_id: environment === "school" ? teacher : guardians[c.guardian],
      environment, status: "observed", opportunities: 2, independent, prompted, prompt_type: prompted ? "verbal" : null,
      context: "اللعب بالمكعبات", note: null, observed_on: addDaysISO(todayISO(), i - days.length), simulated: true,
    }));
  }));
  await ok("observations", db.from("skill_observations").delete().in("student_skill_id", active));
  // المعرّف الثابت يجعل إعادتين متزامنتين تكتبان الصفوف نفسها لا ضعفها
  if (observations.length) await ok("observations", db.from("skill_observations").upsert(observations));
  await clearRuns(db, active);
  return { ...done, observations: observations.length };
}

/** هل بدأ أحد الرحلة؟ كل خطوة فيها تترك تشغيلًا للوكيل. */
export async function demoStarted(db: SupabaseClient): Promise<boolean> {
  const { count, error } = await db.from("agent_runs").select("id, student_skills!inner(students!inner(school_id))", { count: "exact", head: true }).eq("student_skills.students.school_id", SCHOOL);
  return !error && !!count;
}

export type DemoRestart = { ok: true } | { ok: false; code: "wait"; seconds: number } | { ok: false; code: "failed" };
/** مرة كل دقيقة لكل الزوار معًا. الموعد محفوظ في القاعدة، فيسري على كل نسخ الخادم. */
export async function restartDemoSchool(db: SupabaseClient, by: "visitor" | "daily"): Promise<DemoRestart> {
  const now = Date.now(), lock = fixedId("reset:" + Math.floor(now / (RESET_COOLDOWN_S * 1_000)));
  try {
    const last = await ok("last reset", db.from("audit_log").select("created_at").eq("school_id", SCHOOL).eq("action", "demo.reset").order("created_at", { ascending: false }).limit(1).maybeSingle<{ created_at: string }>());
    const seconds = last ? Math.ceil(RESET_COOLDOWN_S - (now - Date.parse(last.created_at)) / 1_000) : 0;
    if (seconds > 0) return { ok: false, code: "wait", seconds: Math.min(seconds, RESET_COOLDOWN_S) };
    const claimed = await db.from("audit_log").insert({ id: lock, school_id: SCHOOL, action: "demo.reset", meta: { by } });
    if (claimed.error?.code === "23505") return { ok: false, code: "wait", seconds: RESET_COOLDOWN_S };
    if (claimed.error) throw new Error("lock " + claimed.error.code);
  } catch (error) {
    console.error("[demo] reset lock failed", (error as Error).message);
    return { ok: false, code: "failed" };
  }
  try {
    await resetDemo(db);
    if (by === "daily") await db.from("audit_log").delete().eq("school_id", SCHOOL).like("action", "demo.%").lt("created_at", new Date(now - 7 * 86_400_000).toISOString());
    return { ok: true };
  } catch (error) {
    console.error("[demo] reset failed", (error as Error).message);
    // محاولة فاشلة لا تحجز الدقيقة
    await db.from("audit_log").delete().eq("id", lock);
    return { ok: false, code: "failed" };
  }
}
