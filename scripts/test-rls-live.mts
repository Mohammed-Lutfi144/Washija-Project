/**
 * فحص الأدوار والعزل على مشروع Supabase الحقيقي بحسابات حقيقية (PLAN-ACCOUNTS — المرحلة أ).
 * التشغيل: npm run test:rls:live   (يتطلب 0004 + npm run seed)
 *
 * ينشئ مؤقتًا: مشرفًا أعلى، ومدرسة ثانية (مدير + معلم + طالب + سجل + تقرير + محادثة)، ومعلمًا موقوفًا،
 * وحسابًا يحاكي التسجيل العام — بكلمات مرور عشوائية لا تُطبع — ثم يحذفها كلها في النهاية.
 * لا يغيّر بيانات العرض.
 */
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createAccount } from "../lib/accounts/create";
import { generatePassword } from "../lib/accounts/password";
import { usernameToEmail } from "../lib/accounts/username";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const demoPw = process.env.DEMO_PASSWORD!;
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });

let fails = 0;
const check = (n: string, ok: boolean, d = "") => {
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${n}${d ? `  — ${d}` : ""}`);
};
const n = (r: { data: unknown[] | null }) => r.data?.length ?? 0;

async function login(email: string, password: string): Promise<SupabaseClient | null> {
  const c = createClient(url, anon, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email, password });
  return error ? null : c;
}

const tag = randomUUID().slice(0, 6);
const temp = {
  users: [] as string[],
  schoolB: "" as string,
};
const pw = { super: generatePassword(), adminB: generatePassword(), teacherB: generatePassword(), off: generatePassword(), probe: generatePassword() };

async function setup() {
  const { data: demoSchool } = await admin.from("schools").select("id").eq("name", "مدرسة العرض").single();
  const { data: b } = await admin.from("schools").insert({ name: `مدرسة اختبار مؤقتة ${tag}`, city: "اختبار" }).select("id").single();
  temp.schoolB = b!.id;

  const mk = async (username: string, role: "super_admin" | "school_admin" | "teacher", school: string | null, password: string) => {
    const id = await createAccount(admin, { email: usernameToEmail(username), password, role, full_name: `اختبار ${username}`, school_id: school, username });
    temp.users.push(id);
    return id;
  };
  const superId = await mk(`tmp.super.${tag}`, "super_admin", null, pw.super);
  await mk(`tmp.admin.b.${tag}`, "school_admin", temp.schoolB, pw.adminB);
  const teacherB = await mk(`tmp.teacher.b.${tag}`, "teacher", temp.schoolB, pw.teacherB);
  const off = await mk(`tmp.off.${tag}`, "teacher", demoSchool!.id, pw.off);
  await admin.from("profiles").update({ is_active: false }).eq("id", off);

  // محتوى في المدرسة ب
  const { data: st } = await admin.from("students").insert({ teacher_id: teacherB, full_name: "طالب المدرسة ب", birth_date: "2018-02-02", need_type: "توحد" }).select("id").single();
  const { data: log } = await admin.from("daily_logs").insert({ student_id: st!.id, teacher_id: teacherB, learned_today: "سري ب", behavior_notes: "سري ب" }).select("id").single();
  await admin.from("reports").insert({ log_id: log!.id, student_id: st!.id, content: {}, source: "fallback" });
  await admin.from("audit_log").insert({ actor_id: superId, school_id: temp.schoolB, action: "test.marker" });

  // محاكاة التسجيل العام: الدور في user_metadata فقط (ما يضبطه المتصل بنفسه)، دون app_metadata
  const { data: probe } = await admin.auth.admin.createUser({
    email: usernameToEmail(`tmp.probe.${tag}`),
    password: pw.probe,
    email_confirm: true,
    user_metadata: { role: "teacher", full_name: "دخيل" },
  });
  temp.users.push(probe.user!.id);
  return { superId, teacherB, studentB: st!.id, probeId: probe.user!.id, off };
}

async function cleanup() {
  for (const id of temp.users) await admin.auth.admin.deleteUser(id);
  if (temp.schoolB) {
    await admin.from("audit_log").delete().eq("school_id", temp.schoolB);
    await admin.from("schools").delete().eq("id", temp.schoolB);
  }
  await admin.from("audit_log").delete().eq("action", "test.marker");
}

async function main() {
  const fx = await setup();
  try {
    // ---------------- الدخول ----------------
    const sup = await login(usernameToEmail(`tmp.super.${tag}`), pw.super);
    const schoolAdmin = await login(usernameToEmail("demo.admin"), demoPw);
    const teacher = await login(usernameToEmail("demo.teacher"), demoPw);
    const parent = await login("parent1@demo.washeeja", demoPw);
    const adminB = await login(usernameToEmail(`tmp.admin.b.${tag}`), pw.adminB);
    const teacherB = await login(usernameToEmail(`tmp.teacher.b.${tag}`), pw.teacherB);
    check("login: super admin", !!sup);
    check("login: demo school admin (demo.admin)", !!schoolAdmin);
    check("login: teacher demo.teacher", !!teacher);
    check("login: parent", !!parent);
    if (!sup || !schoolAdmin || !teacher || !parent || !adminB || !teacherB) throw new Error("login failed");

    const role = async (c: SupabaseClient) => {
      const { data: u } = await c.auth.getUser();
      return (await c.from("profiles").select("role, username, schools(name)").eq("id", u.user!.id).single()).data;
    };
    const r = await Promise.all([sup, schoolAdmin, teacher, parent].map(role));
    check("each login resolves to the right role", r.map((x) => x?.role).join(",") === "super_admin,school_admin,teacher,parent", r.map((x) => x?.role).join(","));
    const schoolName = (x: (typeof r)[number]) => (x?.schools as unknown as { name: string } | null)?.name;
    check("demo staff belong to مدرسة العرض", schoolName(r[1]) === "مدرسة العرض" && schoolName(r[2]) === "مدرسة العرض");

    // ---------------- المشرف الأعلى ----------------
    check("super admin reads all schools", n(await sup.from("schools").select("id")) >= 2);
    check("super admin reads audit_log", n(await sup.from("audit_log").select("id").eq("action", "test.marker")) === 1);
    for (const t of ["students", "daily_logs", "reports", "chat_messages"]) {
      check(`super admin cannot read child content: ${t}`, n(await sup.from(t).select("id")) === 0);
    }

    // ---------------- مدير المدرسة ----------------
    const staff = await schoolAdmin.from("profiles").select("username, role");
    check("school admin sees own school's staff only", (staff.data ?? []).every((p) => ["demo.admin", "demo.teacher", `tmp.off.${tag}`].includes(p.username ?? "")), (staff.data ?? []).map((p) => p.username).join(", "));
    check("school admin sees no parents", n(await schoolAdmin.from("profiles").select("id").eq("role", "parent")) === 0);
    const names = await schoolAdmin.rpc("school_students");
    check("school admin gets names + need via school_students()", n(names) === 5 && !("health_notes" in ((names.data as object[] | null)?.[0] ?? {})));
    for (const t of ["daily_logs", "reports", "chat_messages", "students", "activity_responses", "patterns"]) {
      const res = await schoolAdmin.from(t).select("id");
      check(`school admin cannot read ${t}`, n(res) === 0 && !res.error, res.error?.message ?? "");
    }
    check("school admin cannot read audit_log", n(await schoolAdmin.from("audit_log").select("id")) === 0);

    // ---------------- العزل بين المدارس ----------------
    check("demo teacher sees 5 students, none from school B", n(await teacher.from("students").select("id")) === 5 && n(await teacher.from("students").select("id").eq("id", fx.studentB)) === 0);
    check("demo teacher cannot read school B logs/reports", n(await teacher.from("daily_logs").select("id").eq("student_id", fx.studentB)) === 0 && n(await teacher.from("reports").select("id").eq("student_id", fx.studentB)) === 0);
    check("school B teacher sees only school B student", n(await teacherB.from("students").select("id")) === 1);
    check("school B admin cannot see demo school staff", n(await adminB.from("profiles").select("id").eq("username", "demo.teacher")) === 0);
    check("school B admin's school_students() excludes demo school", n(await adminB.rpc("school_students")) === 1);
    check("demo admin's school_students() excludes school B", !((names.data as { full_name: string }[]) ?? []).some((s) => s.full_name === "طالب المدرسة ب"));
    check("each school admin sees only own school", n(await schoolAdmin.from("schools").select("id")) === 1 && n(await adminB.from("schools").select("id")) === 1);
    check("teacher cannot create a student in another school", !!(await teacher.from("students").insert({ teacher_id: (await teacher.auth.getUser()).data.user!.id, school_id: temp.schoolB, full_name: "x", birth_date: "2018-01-01", need_type: "x" })).error);

    // ---------------- ولي الأمر ----------------
    const kids = await parent.from("students").select("full_name");
    check("parent sees only their child", n(kids) === 1 && kids.data![0].full_name === "سامي");
    const pats = await parent.from("patterns").select("status");
    check("parent sees only the 2 approved seeded patterns", n(pats) === 2 && pats.data!.every((p) => p.status === "approved"));
    check("parent cannot read school B student", n(await parent.from("students").select("id").eq("id", fx.studentB)) === 0);

    // ---------------- التسجيل العام مغلق ----------------
    const { data: probeProfile } = await admin.from("profiles").select("id").eq("id", fx.probeId).maybeSingle();
    check("public sign-up (role in user_metadata) gets NO profile", !probeProfile);
    const probe = await login(usernameToEmail(`tmp.probe.${tag}`), pw.probe);
    check("public sign-up account reads nothing", !!probe && n(await probe.from("students").select("id")) === 0 && n(await probe.from("schools").select("id")) === 0);
    const probeInsert = probe ? await probe.from("students").insert({ teacher_id: fx.probeId, full_name: "x", birth_date: "2018-01-01", need_type: "x" }) : null;
    check("public sign-up account cannot create students", !!probeInsert?.error);

    // ---------------- المعلم الموقوف ----------------
    const off = await login(usernameToEmail(`tmp.off.${tag}`), pw.off);
    // Supabase يقبل كلمة المرور؛ الإيقاف يُفرض في الخادم (proxy/الدخول) وفي RLS
    check("deactivated teacher's session reads no students", !off || n(await off.from("students").select("id")) === 0);
    check("deactivated teacher cannot write logs", !off || !!(await off.from("daily_logs").insert({ student_id: fx.studentB, teacher_id: fx.off, learned_today: "a", behavior_notes: "b" })).error);
  } finally {
    await cleanup();
    const left = await admin.from("schools").select("id").like("name", `%${tag}%`);
    console.log(`\ncleanup: temporary accounts and school removed (${n(left) === 0 ? "ok" : "LEFTOVERS"})`);
  }
  console.log(fails ? `\n${fails} check(s) FAILED` : "\nAll live checks passed");
  process.exit(fails ? 1 : 0);
}

main().catch(async (e) => {
  console.error(e instanceof Error ? e.message : e);
  await cleanup();
  process.exit(1);
});
