/**
 * تهيئة البيانات التجريبية في Supabase.
 * التشغيل: npm run seed   (يقرأ .env.local)
 *
 * - يحذف حسابات العرض السابقة (@demo.washeeja) وكل ما يتبعها (cascade) ثم يعيد إنشاءها.
 * - ينشئ: معلمًا، و5 طلاب، و5 أولياء أمور، و30 يومًا دراسيًا لكل طالب مع الأنشطة والتقارير الاحتياطية والاستجابات.
 * - التقارير القديمة بمصدر fallback حتى لا تُستهلك حصة الذكاء الاصطناعي.
 */
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { buildFallbackReport } from "../lib/reports/fallback";
import { extractYouTubeId } from "../lib/youtube";
import { DEMO_TEACHER, generateSeed } from "./seed-data";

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
    ids.push(...data.users.filter((u) => u.email?.endsWith(DEMO_DOMAIN)).map((u) => u.id));
    if (data.users.length < 200) break;
    page++;
  }
  for (const id of ids) {
    const { error } = await supabase.auth.admin.deleteUser(id);
    if (error) throw error;
  }
  console.log(`• removed ${ids.length} previous demo account(s)`);
}

async function createUser(email: string, role: "teacher" | "parent", full_name: string) {
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { role, full_name },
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

  const teacherId = await createUser(DEMO_TEACHER.email, "teacher", DEMO_TEACHER.full_name);
  console.log(`• teacher ${DEMO_TEACHER.email}`);

  const students = generateSeed(30);
  const logs: Record<string, unknown>[] = [];
  const activities: Record<string, unknown>[] = [];
  const reports: Record<string, unknown>[] = [];
  const responses: Record<string, unknown>[] = [];

  for (const s of students) {
    const parentId = await createUser(s.parent.email, "parent", s.parent.full_name);
    const studentId = randomUUID();

    await must(
      `student ${s.profile.full_name}`,
      supabase.from("students").insert({
        id: studentId,
        teacher_id: teacherId,
        ...s.profile,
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
