/**
 * تهيئة البيانات التجريبية في Supabase.
 * التشغيل: npm run seed   (يقرأ .env.local)
 *
 * يتطلب الهجرة 0004 (المدارس والأدوار الأربعة).
 * - يحذف حسابات العرض السابقة (أولياء الأمور @demo.washeeja، و demo.teacher / demo.admin) وكل ما يتبعها ثم يعيد إنشاءها.
 * - ينشئ «مدرسة العرض» (أو يعيد استخدامها)، ومديرة تجريبية (demo.admin)، ومعلمة (demo.teacher)،
 *   و5 طلاب، و5 أولياء أمور، و30 يومًا دراسيًا لكل طالب مع الأنشطة والتقارير الاحتياطية والاستجابات.
 * - التقارير القديمة بمصدر fallback حتى لا تُستهلك حصة الذكاء الاصطناعي.
 */
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { buildFallbackReport } from "../lib/reports/fallback";
import { extractYouTubeId } from "../lib/youtube";
import { usernameToEmail } from "../lib/accounts/username";
import { DEMO_ADMIN, DEMO_SCHOOL, DEMO_TEACHER, generateSeed } from "./seed-data";

const DEMO_DOMAIN = "@demo.washeeja";

function env(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.error(`Missing ${name} in .env.local`);
    process.exit(1);
  }
  return v;
}

const supabase = createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false, autoRefreshToken: false },
});
const password = env("DEMO_PASSWORD");

async function must<T>(label: string, p: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await p;
  if (error) {
    console.error(`✗ ${label}:`, error);
    process.exit(1);
  }
  return data;
}

async function deleteOldDemoUsers() {
  let page = 1;
  const ids: string[] = [];
  for (;;) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const staff = new Set([usernameToEmail(DEMO_TEACHER.username), usernameToEmail(DEMO_ADMIN.username)]);
    ids.push(...data.users.filter((u) => u.email?.endsWith(DEMO_DOMAIN) || staff.has(u.email ?? "")).map((u) => u.id));
    if (data.users.length < 200) break;
    page++;
  }
  for (const id of ids) {
    const { error } = await supabase.auth.admin.deleteUser(id);
    if (error) throw error;
  }
  console.log(`• removed ${ids.length} previous demo account(s)`);
}

/** الدور والمدرسة في app_metadata (لا يضبطه إلا مفتاح الخدمة)؛ منه يُنشأ الملف الشخصي. */
async function createUser(
  email: string,
  role: "school_admin" | "teacher" | "parent",
  full_name: string,
  school_id: string,
  username: string | null = null,
) {
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role, full_name, school_id, username, must_change_password: false },
  });
  if (error || !data.user) {
    console.error(`✗ create ${email}:`, error);
    process.exit(1);
  }
  return data.user.id;
}

async function insertChunked(table: string, rows: Record<string, unknown>[], size = 200) {
  for (let i = 0; i < rows.length; i += size) {
    await must(`insert ${table}`, supabase.from(table).insert(rows.slice(i, i + size)));
  }
}

async function main() {
  await deleteOldDemoUsers();

  const { data: existingSchool } = await supabase.from("schools").select("id").eq("name", DEMO_SCHOOL.name).limit(1).maybeSingle();
  const schoolId =
    existingSchool?.id ?? (await must("school", supabase.from("schools").insert(DEMO_SCHOOL).select("id").single()))!.id;
  console.log(`• school ${DEMO_SCHOOL.name}`);

  await createUser(usernameToEmail(DEMO_ADMIN.username), "school_admin", DEMO_ADMIN.full_name, schoolId, DEMO_ADMIN.username);
  console.log(`• school admin ${DEMO_ADMIN.username}`);
  const teacherId = await createUser(usernameToEmail(DEMO_TEACHER.username), "teacher", DEMO_TEACHER.full_name, schoolId, DEMO_TEACHER.username);
  console.log(`• teacher ${DEMO_TEACHER.username}`);

  const students = generateSeed(30);
  const logs: Record<string, unknown>[] = [];
  const activities: Record<string, unknown>[] = [];
  const reports: Record<string, unknown>[] = [];
  const responses: Record<string, unknown>[] = [];

  for (const s of students) {
    const parentId = await createUser(s.parent.email, "parent", s.parent.full_name, schoolId);
    const studentId = randomUUID();

    await must(
      `student ${s.profile.full_name}`,
      supabase.from("students").insert({
        id: studentId,
        teacher_id: teacherId,
        ...s.profile,
        guardian_name: s.parent.full_name,
        guardian_relation: s.parent.relation,
        enrollment_date: s.logs[0].log_date,
      }),
    );
    await must(
      "guardian link",
      supabase.from("guardian_links").insert({ student_id: studentId, parent_id: parentId, relation: s.parent.relation }),
    );

    s.logs.forEach((l, idx) => {
      const logId = randomUUID();
      const activityId = randomUUID();
      const isLast = idx === s.logs.length - 1;
      const sentAt = `${l.log_date}T12:30:00Z`;

      logs.push({
        id: logId,
        student_id: studentId,
        teacher_id: teacherId,
        log_date: l.log_date,
        learned_today: l.learned_today,
        behavior_notes: l.behavior_notes,
        behavior_score: l.behavior_score,
        strengths_today: l.strengths_today,
        teacher_notes: l.teacher_notes,
        created_at: sentAt,
      });
      activities.push({
        id: activityId,
        log_id: logId,
        student_id: studentId,
        ...l.activity,
        youtube_id: extractYouTubeId(l.activity.youtube_url),
        created_at: sentAt,
      });
      reports.push({
        log_id: logId,
        student_id: studentId,
        source: "fallback",
        sent_at: sentAt,
        // آخر تقرير لسامي غير مقروء ليظهر للمعلم أن الأهل لم يقرؤوه بعد
        read_at: isLast && s.key === "sami" ? null : `${l.log_date}T17:00:00Z`,
        content: buildFallbackReport({
          studentName: s.profile.full_name,
          learned_today: l.learned_today,
          behavior_notes: l.behavior_notes,
          strengths_today: l.strengths_today,
          teacher_notes: l.teacher_notes,
          activity: l.activity,
        }),
      });
      if (l.response) {
        responses.push({
          activity_id: activityId,
          parent_id: parentId,
          ...l.response,
          created_at: `${l.log_date}T19:00:00Z`,
        });
      }
    });
    console.log(`• ${s.profile.full_name} (${s.profile.need_type}) ← ${s.parent.email}`);
  }

  await insertChunked("daily_logs", logs);
  await insertChunked("home_activities", activities);
  await insertChunked("reports", reports);
  await insertChunked("activity_responses", responses);

  const codes = await must(
    "invite codes",
    supabase.from("students").select("full_name, invite_code").eq("teacher_id", teacherId),
  );
  console.log(`\n✓ seeded ${logs.length} logs, ${activities.length} activities, ${reports.length} reports, ${responses.length} responses`);
  console.table(codes);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
