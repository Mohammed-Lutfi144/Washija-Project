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
