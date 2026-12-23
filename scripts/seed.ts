/**
 * تهيئة البيانات التجريبية في Supabase.
 * التشغيل: npm run seed   (يقرأ .env.local)
 *
 * يتطلب الهجرة 0004 (المدارس والأدوار الأربعة).
 * - يحذف حسابات العرض السابقة (أولياء الأمور @demo.washeeja، و demo.teacher / demo.admin) وكل ما يتبعها ثم يعيد إنشاءها.
 * - ينشئ «مدرسة العرض» (أو يعيد استخدامها)، ومديرة تجريبية (demo.admin)، ومعلمة (demo.teacher)،
 *   و5 طلاب، و5 أولياء أمور، و30 يومًا دراسيًا لكل طالب مع الأنشطة والتقارير الاحتياطية والاستجابات.
 * - يعمل على Supabase المحلي فقط: يحذف حسابات ويعيد إنشاءها، فيرفض أي قاعدة أخرى بلا استثناء.
 * - التقارير القديمة بمصدر fallback حتى لا تُستهلك حصة الذكاء الاصطناعي.
 */
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { buildFallbackReport } from "../lib/reports/fallback";
import { extractYouTubeId } from "../lib/youtube";
import { createAccount } from "../lib/accounts/create";
import { usernameToEmail } from "../lib/accounts/username";
import { runRulesForStudent } from "../lib/patterns/rules";
import { DEMO_ADMIN, DEMO_SCHOOL, DEMO_TEACHER, generateSeed, type SeedLog } from "./seed-data";

const DEMO_DOMAIN = "@demo.washeeja";

function env(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.error(`Missing ${name} in .env.local`);
    process.exit(1);
  }
  return v;
}

// لا يكفي تأكيد LIVE_DB_CONFIRMED_HOST هنا: هذا السكربت لا يعمل على قاعدة الموقع أبدًا
if (!["127.0.0.1", "localhost"].includes(new URL(env("NEXT_PUBLIC_SUPABASE_URL")).hostname)) {
  console.error("Refusing to seed: this script deletes accounts and runs on local Supabase only. Nothing was changed.");
  process.exit(1);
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

/** حساب + ملفه الشخصي (الدور والمدرسة) عبر createAccount المشتركة. */
async function createUser(
  email: string,
  role: "school_admin" | "teacher" | "parent",
  full_name: string,
  school_id: string,
  username: string | null = null,
) {
  try {
    return await createAccount(supabase, { email, password, role, full_name, school_id, username });
  } catch (e) {
    console.error(`✗ create ${email}:`, e instanceof Error ? e.message : e);
    process.exit(1);
  }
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
  const seeded: Record<string, { studentId: string; logs: (SeedLog & { id: string })[] }> = {};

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

    seeded[s.key] = { studentId, logs: [] };
    s.logs.forEach((l, idx) => {
      const logId = randomUUID();
      seeded[s.key].logs.push({ ...l, id: logId });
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

  await seedPatternsAndAlerts(seeded);

  const codes = await must(
    "invite codes",
    supabase.from("students").select("full_name, invite_code").eq("teacher_id", teacherId),
  );
  console.log(`\n✓ seeded ${logs.length} logs, ${activities.length} activities, ${reports.length} reports, ${responses.length} responses`);
  console.table(codes);
}

type Ev = { date: string; log_id: string; quote: string };
const ev = (logs: (SeedLog & { id: string })[], pick: (l: SeedLog) => string | null | undefined): Ev[] =>
  logs.flatMap((l) => {
    const q = pick(l);
    return q ? [{ date: l.log_date, log_id: l.id, quote: q }] : [];
  });

/**
 * أنماط وتنبيهات جاهزة للعرض دون استدعاء Gemini (لا تُستهلك الحصة):
 *  - لسامي: نمطان معتمدان (المطابقة البصرية، أثر النشاط الحركي) ونمط معلّق (بداية الأسبوع)،
 *    وأدلتها من سجلاته المزروعة نفسها.
 *  - تنبيهان من القواعد الثابتة الحقيقية على البيانات المزروعة (عمر: 3 أنشطة «لم يتم»، ريم: «لم أفهم» متكرر).
 */
async function seedPatternsAndAlerts(seeded: Record<string, { studentId: string; logs: (SeedLog & { id: string })[] }>) {
  const sami = seeded.sami;
  const all = sami.logs;
  const first = all[0].log_date;
  const last = all.at(-1)!.log_date;
  const visual = ev(all, (l) => (l.strengths_today && /مطابق|طابق/.test(l.strengths_today) ? l.strengths_today : null));
  const motor = ev(all, (l) => (l.behavior_notes.includes("الترامبولين") ? "بعد نشاط القفز على الترامبولين هدأ وجلس للعمل بتركيز أطول" : null));
  const sunday = ev(all, (l) => (new Date(`${l.log_date}T00:00:00Z`).getUTCDay() === 0 ? l.behavior_notes.split(".")[0] : null));
  const base = { student_id: sami.studentId, period_start: first, period_end: last, scope: "longterm" };
  const range = (e: Ev[]) => ({ first_seen: e[0].date, last_seen: e.at(-1)!.date, occurrences: 3 });

  await must(
    "patterns",
    supabase.from("patterns").insert([
      {
        ...base,
        ...range(visual),
        category: "strength",
        title: "سامي يبرع في المطابقة البصرية",
        description: "يُنهي سامي مهام مطابقة الصور والأشكال بسرعة ودقة لافتة منذ بداية المتابعة، ويمكن البناء على هذه القوة في تعليم مهارات جديدة.",
        evidence: visual,
        confidence: 0.95,
        is_persistent: true,
        status: "approved",
      },
      {
        ...base,
        ...range(motor),
        category: "behavior",
        title: "النشاط الحركي يساعد سامي على الهدوء والتركيز",
        description: "بعد القفز على الترامبولين أو اللعب الحركي يهدأ سامي ويجلس للعمل بتركيز أطول؛ يفيد تقديم نشاط حركي قصير قبل مهام الجلوس.",
        evidence: motor,
        confidence: 0.93,
        is_persistent: true,
        status: "approved",
      },
      {
        ...base,
        ...range(sunday),
        occurrences: 1,
        category: "behavior",
        title: "صعوبة في التركيز والانتقال بداية الأسبوع",
        description: "يتكرر تشتت سامي وصعوبة الانتقال بين الأنشطة يوم الأحد مقارنة ببقية الأيام؛ قد يساعد التمهيد بجدول الصور قبل بداية الأسبوع.",
        evidence: sunday,
        confidence: 0.88,
        is_persistent: false,
        status: "pending",
      },
    ]),
  );
  console.log(`• patterns for سامي: 2 approved, 1 pending (evidence ${visual.length}/${motor.length}/${sunday.length} logs)`);

  let alerts = 0;
  for (const { studentId } of Object.values(seeded)) alerts += (await runRulesForStudent(supabase, studentId)).length;
  console.log(`• alerts from fixed rules: ${alerts}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
