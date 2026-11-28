// أدوات قاعدة البيانات لتصوير الفيديو: لقطة للحالة، وتنظيف كل ما أنشأه التصوير.
// تُشغَّل بـ: node --env-file=../../.env.local db.mjs snapshot|cleanup|pending-pattern
// لا تطبع أي مفتاح أو كلمة مرور أو رمز دعوة.
import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, "../..");
export const TMP = path.join(ROOT, "video", ".tmp");
export const STATE_FILE = path.join(TMP, "state.json");

export function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase env missing (.env.local)");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function readState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
  } catch {
    return {};
  }
}
export function writeState(patch) {
  fs.mkdirSync(TMP, { recursive: true });
  const s = { ...readState(), ...patch };
  fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));
  return s;
}

async function count(sb, table, filter) {
  let q = sb.from(table).select("*", { count: "exact", head: true });
  if (filter) q = filter(q);
  const { count: n, error } = await q;
  if (error) throw new Error(`${table}: ${error.message}`);
  return n;
}

export async function snapshot(sb = admin()) {
  const tables = ["schools", "profiles", "students", "daily_logs", "home_activities", "reports", "activity_responses", "guardian_links", "parent_invites", "parent_devices", "chat_messages", "alerts", "pattern_runs", "audit_log"];
  const out = {};
  for (const t of tables) out[t] = await count(sb, t);
  out.alerts_active = await count(sb, "alerts", (q) => q.eq("dismissed", false));
  const { data: pats } = await sb.from("patterns").select("id,title,status,teacher_comment,students(full_name)").order("created_at");
  out.patterns = (pats ?? []).map((p) => ({ id: p.id, student: p.students?.full_name, status: p.status, title: p.title, teacher_comment: p.teacher_comment }));
  out.patterns_by_status = out.patterns.reduce((a, p) => ((a[p.status] = (a[p.status] ?? 0) + 1), a), {});
  const { data: studs } = await sb.from("students").select("id,full_name").order("created_at");
  out.student_names = (studs ?? []).map((s) => s.full_name);
  let users = 0;
  for (let page = 1; ; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    users += data.users.length;
    if (data.users.length < 1000) break;
  }
  out.auth_users = users;
  return out;
}

/** يحذف الطالب التجريبي وكل ما يتفرع منه، وحساب ولي الأمر الداخلي، ويعيد النمط المعتمد إلى «معلّق». */
export async function cleanup(sb = admin()) {
  const st = readState();
  const done = [];
  const studentIds = [];
  if (st.studentId) studentIds.push(st.studentId);
  // احتياط: أي طالب بالاسم التجريبي أُنشئ في التصوير
  if (st.studentName) {
    const { data } = await sb.from("students").select("id").eq("full_name", st.studentName);
    for (const r of data ?? []) if (!studentIds.includes(r.id)) studentIds.push(r.id);
  }

  for (const sid of studentIds) {
    const { data: links } = await sb.from("guardian_links").select("parent_id").eq("student_id", sid);
    const parentIds = (links ?? []).map((l) => l.parent_id);
    const { data: invs } = await sb.from("parent_invites").select("id,parent_id").eq("student_id", sid);
    for (const i of invs ?? []) if (i.parent_id && !parentIds.includes(i.parent_id)) parentIds.push(i.parent_id);
    const inviteIds = (invs ?? []).map((i) => i.id);

    const { data: logs } = await sb.from("daily_logs").select("id").eq("student_id", sid);
    const logIds = (logs ?? []).map((l) => l.id);
    const { data: acts } = await sb.from("home_activities").select("id").eq("student_id", sid);
    const actIds = (acts ?? []).map((a) => a.id);

    const del = async (table, col, vals, label) => {
      if (!vals.length) return;
      const { count: n, error } = await sb.from(table).delete({ count: "exact" }).in(col, vals);
      if (error) throw new Error(`${table}: ${error.message}`);
      done.push(`${label}: ${n}`);
    };
    await del("chat_messages", "student_id", [sid], "رسائل المساعد");
    await del("activity_responses", "activity_id", actIds, "استجابات ولي الأمر");
    await del("reports", "student_id", [sid], "التقارير");
    await del("home_activities", "student_id", [sid], "الأنشطة المنزلية");
    await del("daily_logs", "student_id", [sid], "السجلات اليومية");
    await del("alerts", "student_id", [sid], "التنبيهات");
    await del("patterns", "student_id", [sid], "الأنماط");
    await del("pattern_runs", "student_id", [sid], "تشغيلات تحليل الأنماط");
    await del("parent_invites", "student_id", [sid], "دعوات ولي الأمر");
    await del("guardian_links", "student_id", [sid], "روابط ولي الأمر");
    // ولي أمر لا يرتبط بأي طفل آخر: أجهزته ومحادثاته وحسابه
    for (const pid of parentIds) {
      const { count: others } = await sb.from("guardian_links").select("*", { count: "exact", head: true }).eq("parent_id", pid);
      if (others) continue;
      await del("parent_devices", "parent_id", [pid], "أجهزة ولي الأمر");
      await del("chat_messages", "parent_id", [pid], "رسائل المساعد (ولي الأمر)");
      await del("audit_log", "actor_id", [pid], "سجل التدقيق (ولي الأمر)");
      await del("profiles", "id", [pid], "ملف ولي الأمر");
      const { error } = await sb.auth.admin.deleteUser(pid);
      if (error) throw new Error(`auth user: ${error.message}`);
      done.push("حساب ولي الأمر الداخلي (auth): 1");
    }
    await del("audit_log", "target_id", [sid, ...logIds, ...actIds, ...inviteIds, ...parentIds], "سجل التدقيق (الطالب ودعواته)");
    const { error } = await sb.from("students").delete().eq("id", sid);
    if (error) throw new Error(`students: ${error.message}`);
    done.push("الطالب التجريبي: 1");
  }

  // جهاز ولي أمر العرض (أم سامي) الذي سُجّل عند دخول لقطات 07 واللقطات الثابتة بزر «ادخل كولي أمر»
  if (st.startedAt) {
    let demoParent;
    for (let page = 1; !demoParent; page++) {
      const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw error;
      demoParent = data.users.find((u) => u.email === "parent1@demo.washeeja");
      if (data.users.length < 1000) break;
    }
    if (demoParent) {
      const { count: n, error } = await sb.from("parent_devices").delete({ count: "exact" }).eq("parent_id", demoParent.id).gte("first_seen", st.startedAt);
      if (error) throw new Error(`parent_devices: ${error.message}`);
      if (n) done.push(`جهاز ولي أمر العرض المسجّل أثناء التصوير: ${n}`);
    }
  }

  // النمط الذي اعتُمد في المشهد 06 يعود معلّقًا
  if (st.approvedPattern) {
    const p = st.approvedPattern;
    const { error } = await sb.from("patterns").update({ status: "pending", teacher_comment: p.teacher_comment ?? null }).eq("id", p.id);
    if (error) throw new Error(`patterns: ${error.message}`);
    done.push(`النمط «${p.title}» أُعيد إلى معلّق`);
    const { count: n } = await sb.from("audit_log").delete({ count: "exact" }).eq("target_id", p.id).gte("created_at", st.startedAt ?? "2100-01-01");
    if (n) done.push(`سجل التدقيق (اعتماد النمط): ${n}`);
  }
  return done;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const cmd = process.argv[2];
  if (cmd === "snapshot") console.log(JSON.stringify(await snapshot(), null, 2));
  else if (cmd === "cleanup") {
    const before = await snapshot();
    const done = await cleanup();
    const after = await snapshot();
    console.log(JSON.stringify({ done, before: { students: before.students, logs: before.daily_logs }, after }, null, 2));
  } else console.log("usage: db.mjs snapshot|cleanup");
}
