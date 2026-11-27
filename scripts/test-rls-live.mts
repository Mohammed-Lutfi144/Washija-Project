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
  schoolC: "" as string,
};
const pw = {
  super: generatePassword(), adminB: generatePassword(), teacherB: generatePassword(), off: generatePassword(), probe: generatePassword(),
  adminC: generatePassword(), c1: generatePassword(), c2: generatePassword(), c3: generatePassword(),
};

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
  // المدرسة ج: مدير + ثلاثة معلمين (الثالث موقوف) + طالب بسجل — لاختبار النقل والإحصاء
  const { data: c } = await admin.from("schools").insert({ name: `مدرسة اختبار مؤقتة ج ${tag}`, city: "اختبار" }).select("id").single();
  temp.schoolC = c!.id;
  await mk(`tmp.admin.c.${tag}`, "school_admin", temp.schoolC, pw.adminC);
  const c1 = await mk(`tmp.c1.${tag}`, "teacher", temp.schoolC, pw.c1);
  const c2 = await mk(`tmp.c2.${tag}`, "teacher", temp.schoolC, pw.c2);
  const c3 = await mk(`tmp.c3.${tag}`, "teacher", temp.schoolC, pw.c3);
  await admin.from("profiles").update({ is_active: false }).eq("id", c3);
  const { data: sc } = await admin.from("students").insert({ teacher_id: c1, full_name: "طالب المدرسة ج", birth_date: "2018-03-03", need_type: "تأخر نطق", health_notes: "سري ج", enrollment_date: "2026-10-01" }).select("id").single();
  await admin.from("daily_logs").insert({ student_id: sc!.id, teacher_id: c1, learned_today: "نص سري ج", behavior_notes: "نص سري ج" });

  return { superId, teacherB, studentB: st!.id, probeId: probe.user!.id, off, c1, c2, c3, studentC: sc!.id };
}

async function cleanup() {
  for (const id of temp.users) await admin.auth.admin.deleteUser(id);
  for (const sid of [temp.schoolC].filter(Boolean)) {
    await admin.from("audit_log").delete().eq("school_id", sid);
    await admin.from("schools").delete().eq("id", sid);
  }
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

    // ---------------- دوال الإحصاء (0006): العزل ----------------
    const adminC = (await login(usernameToEmail(`tmp.admin.c.${tag}`), pw.adminC))!;
    const c1 = (await login(usernameToEmail(`tmp.c1.${tag}`), pw.c1))!;
    type Dash = { students: number; teachers: number } | null;
    const dash = async (cl: SupabaseClient, t: string | null = null) => (await cl.rpc("school_dashboard", { p_teacher: t })).data as Dash;
    check("stats: demo admin dashboard = demo school only (5 students)", (await dash(schoolAdmin))?.students === 5);
    check("stats: school B admin dashboard = 1 student", (await dash(adminB))?.students === 1);
    check("stats: school C admin dashboard = own counts (1 student, 3 teachers)", (await dash(adminC))?.students === 1 && (await dash(adminC))?.teachers === 3);
    check("stats: demo admin cannot get a school B teacher's dashboard", (await dash(schoolAdmin, fx.teacherB)) === null);
    check("stats: demo admin school_teacher_stats(other school teacher) → no rows", n(await schoolAdmin.rpc("school_teacher_stats", { p_teacher: fx.teacherB })) === 0);
    const statusNames = ((await schoolAdmin.rpc("school_students_status")).data ?? []) as { full_name: string }[];
    check("stats: demo admin school_students_status has no other-school student", statusNames.length === 5 && !statusNames.some((x) => x.full_name.includes("المدرسة")));
    const cStatus = ((await adminC.rpc("school_students_status")).data ?? []) as Record<string, unknown>[];
    check("stats: students_status returns names/status only (no health notes or log text)", cStatus.length === 1 && !JSON.stringify(cStatus).includes("سري"));
    check("stats: dashboard JSON carries no log text", !JSON.stringify(await dash(adminC)).includes("سري"));
    check("stats: teacher calling school_dashboard gets nothing", (await dash(teacher)) === null && (await dash(c1)) === null);
    check("stats: teacher calling school_teacher_stats / students_status gets no rows", n(await teacher.rpc("school_teacher_stats")) === 0 && n(await teacher.rpc("school_students_status")) === 0);
    check("stats: parent and super admin get nothing", (await dash(parent)) === null && (await dash(sup)) === null);
    check("school admin still reads no logs directly", n(await adminC.from("daily_logs").select("id")) === 0);

    // ---------------- نقل الطلاب ----------------
    const tr = (cl: SupabaseClient, from: string, to: string, ids: string[] | null = null) => cl.rpc("transfer_students", { p_from: from, p_to: to, p_students: ids });
    check("transfer: refused to a suspended teacher", ((await tr(adminC, fx.c1, fx.c3)).error?.message ?? "").includes("target_teacher_unavailable"));
    check("transfer: refused to a teacher in another school", !!(await tr(adminC, fx.c1, fx.teacherB)).error);
    check("transfer: another school's admin cannot move school C students", !!(await tr(adminB, fx.c1, fx.c2)).error);
    check("transfer: a teacher cannot call it", !!(await tr(c1, fx.c1, fx.c2)).error);
    check("transfer: teacher cannot change teacher_id directly", n(await c1.from("students").update({ teacher_id: fx.c2 }).eq("id", fx.studentC).select("id")) === 0);
    const moved = await tr(adminC, fx.c1, fx.c2, [fx.studentC]);
    check("transfer: admin moves the student C1 → C2", moved.data === 1, moved.error?.message ?? "");
    const c2c = (await login(usernameToEmail(`tmp.c2.${tag}`), pw.c2))!;
    check("transfer: C2 now sees the student and their history", n(await c2c.from("students").select("id").eq("id", fx.studentC)) === 1 && n(await c2c.from("daily_logs").select("id").eq("student_id", fx.studentC)) === 1);
    check("transfer: C1 no longer sees the student", n(await c1.from("students").select("id").eq("id", fx.studentC)) === 0);
    const { data: trAudit } = await admin.from("audit_log").select("meta").eq("school_id", temp.schoolC).eq("action", "students.transfer");
    check("transfer: audited with a count only", trAudit?.length === 1 && JSON.stringify(trAudit[0].meta) === '{"count":1}');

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
