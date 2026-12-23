/**
 * بيانات عرض المهارات على Supabase محلي، أو على القاعدة الحالية عبر scripts/live-db.mjs بعد موافقة صريحة. يرفض أي عنوان آخر.
 * node --conditions=react-server --import tsx --env-file=<ملف بيئة محلي> scripts/skill-demo.ts [--baseline | --exact]
 *   بلا خيار: حسابات وطالب ومهارة دون ملاحظات.
 *   --baseline: بداية العرض. ينقص سامي ملاحظة المدرسة اليوم (2 من 2) ليكتمل 9/10 مقابل 3/10 في البيت.
 *     ليان ونوّاف طفلا الأسرة الثانية: الأولى أداؤها متقارب، والثاني بياناته قليلة.
 *   --core: حسابات وطلاب فقط، ويعمل على قاعدة بلا ترحيلات المهارات.
 *   --exact: خمسة أيام سابقة بالمجموع 9/10 و3/10.
 *   --accounts: يحذف حسابات العرض الأربعة وينشئها من جديد (يُخرج كل من دخل بها).
 * كل تشغيل يعيد «مدرسة عرض الوكيل» إلى نقطة البداية، ولا يمس أي مدرسة أخرى. البيانات نفسها في lib/agent/demo-reset.ts.
 */
import { createClient } from "@supabase/supabase-js";
import { assertSafeTarget } from "./safe-target.mjs";
import { createAccount } from "../lib/accounts/create";
import { AGENT_DEMO, AGENT_DEMO_EMAILS } from "../lib/agent/demo-accounts";
import { clearDemoStudents, demoPeople, resetDemo } from "../lib/agent/demo-reset";

const need = (name: string) => {
  const v = process.env[name];
  if (!v) throw new Error("Missing " + name);
  return v;
};
const url = need("NEXT_PUBLIC_SUPABASE_URL");
assertSafeTarget(url);
const db = createClient(url, need("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false, autoRefreshToken: false } });
const password = need("DEMO_PASSWORD");
const flag = (name: string) => process.argv.includes("--" + name);

const ACCOUNTS = [
  { email: AGENT_DEMO.teacher, role: "teacher", full_name: "المعلمة نورة", username: "agent.teacher" },
  { email: AGENT_DEMO.parent, role: "parent", full_name: "أم سامي", username: null },
  { email: AGENT_DEMO.otherTeacher, role: "teacher", full_name: "معلمة أخرى", username: "agent.teacher2" },
  { email: AGENT_DEMO.otherParent, role: "parent", full_name: "أم نوّاف", username: null },
] as const;

async function main() {
  let people = await demoPeople(db);
  if (flag("accounts")) {
    await clearDemoStudents(db);
    for (const [email, id] of people) {
      if (!AGENT_DEMO_EMAILS.includes(email)) continue;
      const { error } = await db.auth.admin.deleteUser(id);
      if (error) throw error;
    }
    people = new Map();
  }
  const { error } = await db.from("schools").upsert(AGENT_DEMO.school);
  if (error) throw new Error("school: " + error.message);
  await Promise.all(ACCOUNTS.filter(a => !people.has(a.email)).map(a => createAccount(db, { ...a, password, school_id: AGENT_DEMO.school.id })));
  console.log(JSON.stringify(await resetDemo(db, flag("core") ? "core" : flag("exact") ? "exact" : flag("baseline") ? "baseline" : "empty")));
}

main().catch(e => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
