import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { UNCLEAR_REASON } from "@/lib/constants";
import { addDaysISO, todayISO } from "@/lib/dates";

/**
 * القواعد الثابتة دون ذكاء (القسم 6.6) — تعمل عند كل حفظ سجل أو استجابة، ومن المهمة اليومية.
 * تُكتب التنبيهات بعميل الخدمة (ولي الأمر لا يملك إنشاء تنبيهات، والقاعدة يجب أن تعمل عند استجابته).
 * لا يتكرر تنبيه من النوع نفسه ما دام السابق غير مُخفى (وللتذكير اليومي: مرة واحدة في اليوم).
 */

export type AlertKind = "behavior_streak" | "not_done_streak" | "unclear_activity" | "not_documented";

type Fired = { kind: AlertKind; message: string };

async function evaluate(admin: SupabaseClient, studentId: string, name: string, opts: { checkUndocumented: boolean; today: string }) {
  const fired: Fired[] = [];

  // 1) ثلاثة سجلات متتالية بدرجة سلوك ≤ 2
  const { data: logs } = await admin
    .from("daily_logs")
    .select("log_date, behavior_score")
    .eq("student_id", studentId)
    .order("log_date", { ascending: false })
    .limit(3);
  if (logs?.length === 3 && logs.every((l) => l.behavior_score != null && l.behavior_score <= 2)) {
    fired.push({ kind: "behavior_streak", message: `لاحظنا صعوبة متكررة هذه الأيام مع ${name} (ثلاثة أيام متتالية). قد يفيد مراجعة ما تغيّر في يومه.` });
  }

  // 2) ثلاثة أنشطة متتالية «لم يتم» ← مراجعة مناسبة النشاط (وليس لوم الأهل)
  const { data: acts } = await admin
    .from("home_activities")
    .select("created_at, activity_responses(status, reasons, created_at)")
    .eq("student_id", studentId)
    .order("created_at", { ascending: false })
    .limit(3)
    .returns<{ created_at: string; activity_responses: { status: string; reasons: string[] } | null }[]>();
  if (acts?.length === 3 && acts.every((a) => a.activity_responses?.status === "not_done")) {
    fired.push({
      kind: "not_done_streak",
      message: `آخر ثلاثة أنشطة منزلية لـ${name} لم تُنفذ. قد يحتاج النشاط تبسيطًا أو مدة أقصر أو وقتًا أنسب للأسرة.`,
    });
  }

  // 3) «لم أفهم طريقة النشاط» مرتين أو أكثر خلال آخر 30 يومًا ← اقتراح إرفاق فيديو
  const { data: recent } = await admin
    .from("home_activities")
    .select("activity_responses!inner(reasons, created_at)")
    .eq("student_id", studentId)
    .gte("created_at", `${addDaysISO(opts.today, -30)}T00:00:00Z`)
    .contains("activity_responses.reasons", [UNCLEAR_REASON]);
  if ((recent?.length ?? 0) >= 2) {
    fired.push({
      kind: "unclear_activity",
      message: `ذكرت أسرة ${name} أكثر من مرة أنها لم تفهم طريقة النشاط. جرّب إرفاق فيديو قصير أو كتابة الخطوات بتفصيل أكبر.`,
    });
  }

  // 4) لم يُوثَّق اليوم حتى نهاية الدوام (من المهمة اليومية فقط)
  if (opts.checkUndocumented) {
    const { count } = await admin.from("daily_logs").select("id", { count: "exact", head: true }).eq("student_id", studentId).eq("log_date", opts.today);
    if (!count) fired.push({ kind: "not_documented", message: `لم يُوثَّق يوم ${name} اليوم بعد. تذكير لطيف قبل نهاية اليوم.` });
  }
  return fired;
}

export async function runRulesForStudent(
  admin: SupabaseClient,
  studentId: string,
  opts: { checkUndocumented?: boolean; today?: string } = {},
): Promise<Fired[]> {
  const today = opts.today ?? todayISO();
  const { data: s } = await admin.from("students").select("full_name").eq("id", studentId).single();
  if (!s) return [];
  const fired = await evaluate(admin, studentId, s.full_name, { checkUndocumented: !!opts.checkUndocumented, today });
  if (!fired.length) return [];

  const { data: open } = await admin
    .from("alerts")
    .select("kind, created_at")
    .eq("student_id", studentId)
    .eq("audience", "teacher")
    .eq("dismissed", false)
    .in("kind", fired.map((f) => f.kind));
  const isOpen = (k: AlertKind) =>
    (open ?? []).some((a) => a.kind === k && (k !== "not_documented" || todayISO(new Date(a.created_at)) === today));
  const fresh = fired.filter((f) => !isOpen(f.kind));
  if (fresh.length) {
    await admin.from("alerts").insert(fresh.map((f) => ({ student_id: studentId, audience: "teacher", kind: f.kind, message: f.message })));
  }
  return fresh;
}

/** غلاف آمن للاستدعاء بعد الحفظ: لا يُفشل العملية الأصلية أبدًا. */
export async function runRulesSafely(studentId: string) {
  try {
    const { createAdminClient } = await import("@/lib/supabase/admin");
    await runRulesForStudent(createAdminClient(), studentId);
  } catch (err) {
    console.error("[rules] failed:", err instanceof Error ? err.message : "unknown");
  }
}
