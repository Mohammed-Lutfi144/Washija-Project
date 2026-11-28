import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDaysISO, todayISO } from "@/lib/dates";

export type SchoolStats = {
  teachers: number;
  admins: number;
  students: number;
  /** آخر 7 أيام: أرقام مجمّعة فقط */
  logs7d: number;
  reportsRead7d: number;
  responses7d: number;
};

/**
 * إحصاءات مجمّعة لكل مدرسة للمشرف الأعلى (PLAN-ACCOUNTS 4).
 * تُحسب بمفتاح الخدمة لأن المشرف لا يقرأ محتوى الأطفال عبر RLS، لكنها استعلامات عدّ فقط
 * (count, head: true) فلا يُجلب أي صف ولا نص ولا اسم طفل. يُستدعى بعد التحقق من دور super_admin.
 */
export async function schoolStats(admin: SupabaseClient, schoolIds: string[]): Promise<Record<string, SchoolStats>> {
  if (!schoolIds.length) return {};
  const since = addDaysISO(todayISO(), -7);
  const head = { count: "exact" as const, head: true };

  const one = async (id: string): Promise<[string, SchoolStats]> => {
    const [teachers, admins, students, logs, reads, responses] = await Promise.all([
      admin.from("profiles").select("id", head).eq("school_id", id).eq("role", "teacher"),
      admin.from("profiles").select("id", head).eq("school_id", id).eq("role", "school_admin"),
      admin.from("students").select("id", head).eq("school_id", id),
      admin.from("daily_logs").select("id, students!inner(school_id)", head).eq("students.school_id", id).gte("log_date", since),
      admin.from("reports").select("id, students!inner(school_id)", head).eq("students.school_id", id).gte("read_at", `${since}T00:00:00Z`),
      admin
        .from("activity_responses")
        .select("id, home_activities!inner(students!inner(school_id))", head)
        .eq("home_activities.students.school_id", id)
        .gte("created_at", `${since}T00:00:00Z`),
    ]);
    return [
      id,
      {
        teachers: teachers.count ?? 0,
        admins: admins.count ?? 0,
        students: students.count ?? 0,
        logs7d: logs.count ?? 0,
        reportsRead7d: reads.count ?? 0,
        responses7d: responses.count ?? 0,
      },
    ];
  };
  return Object.fromEntries(await Promise.all(schoolIds.map(one)));
}

type CountsRow = { school_id: string; teachers: number; admins: number; students: number; logs7d: number; reports_read7d: number; responses7d: number };

/**
 * أعداد كل المدارس في جولة واحدة عبر admin_school_counts (هجرة 0009، تتحقق داخليًا من super_admin)
 * — تعمل بعميل المستخدم. إن لم تكن الدالة مطبّقة بعد ← null، فيعود المستدعي إلى schoolStats.
 */
export async function schoolCounts(supabase: SupabaseClient, schoolId?: string): Promise<Record<string, SchoolStats> | null> {
  const { data, error } = await supabase.rpc("admin_school_counts", schoolId ? { p_school: schoolId } : {});
  if (error || !data) return null;
  return Object.fromEntries(
    (data as CountsRow[]).map((r) => [
      r.school_id,
      { teachers: r.teachers, admins: r.admins, students: r.students, logs7d: r.logs7d, reportsRead7d: r.reports_read7d, responses7d: r.responses7d },
    ]),
  );
}
