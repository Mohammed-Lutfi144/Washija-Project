import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/** مخرجات دوال الإحصاء (0006) — أرقام مجمّعة فقط. */
export type Dashboard = {
  window: { from: string; to: string };
  teachers: number;
  active_teachers: number;
  students: number;
  documentation_rate: number | null;
  documented_days: number;
  expected_days: number;
  read_rate: number | null;
  reports_sent: number;
  completion_rate: number | null;
  activities: { total: number; done: number; partial: number; not_done: number; no_response: number };
  students_without_logs: number;
  parents_not_joined: number;
  weekly: { week_start: string; expected: number; documented: number }[];
};

export type TeacherStat = {
  teacher_id: string;
  full_name: string;
  username: string | null;
  is_active: boolean;
  must_change_password: boolean;
  students: number;
  documentation_rate: number | null;
  read_rate: number | null;
  completion_rate: number | null;
  last_log: string | null;
};

export type StudentStatus = {
  id: string;
  full_name: string;
  need_type: string;
  teacher_id: string;
  teacher_name: string | null;
  last_log: string | null;
  documented_14: number;
  expected_14: number;
  has_guardian: boolean;
};

/** «غير متاح» = الدوال غير موجودة بعد (هجرة 0006 لم تُطبَّق) — تعرض الواجهة رسالة لطيفة بدل الكسر. */
export type Loaded<T> = { data: T; available: true } | { data: null; available: false };

const missing = (msg?: string) => !!msg && /function|schema cache|does not exist/i.test(msg);

export async function loadDashboard(supabase: SupabaseClient, teacherId: string | null = null): Promise<Loaded<Dashboard | null>> {
  const { data, error } = await supabase.rpc("school_dashboard", { p_teacher: teacherId });
  if (error) return missing(error.message) ? { data: null, available: false } : { data: null, available: true };
  return { data: data as Dashboard | null, available: true };
}

export async function loadTeacherStats(supabase: SupabaseClient, teacherId: string | null = null): Promise<Loaded<TeacherStat[]>> {
  const { data, error } = await supabase.rpc("school_teacher_stats", { p_teacher: teacherId });
  if (error) return missing(error.message) ? { data: null, available: false } : { data: [], available: true };
  return { data: (data ?? []) as TeacherStat[], available: true };
}

export async function loadStudentsStatus(supabase: SupabaseClient): Promise<Loaded<StudentStatus[]>> {
  const { data, error } = await supabase.rpc("school_students_status");
  if (error) return missing(error.message) ? { data: null, available: false } : { data: [], available: true };
  return { data: (data ?? []) as StudentStatus[], available: true };
}

export const pct = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `${Math.round(n * 100)}%`);
