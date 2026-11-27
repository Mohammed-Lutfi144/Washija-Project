import type { Metadata } from "next";
import Link from "next/link";
import { UserPlus } from "lucide-react";
import { SchoolTeachersTable } from "@/components/school-teachers-table";
import { StatsUnavailable } from "@/components/stats-unavailable";
import { buttonClasses } from "@/components/ui/button";
import { countNoun, TEACHERS } from "@/lib/arabic";
import { requireRole } from "@/lib/auth";
import { loadTeacherStats, type TeacherStat } from "@/lib/school/data";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "المعلمون — وَشيجة" };

export default async function TeachersPage() {
  const profile = await requireRole("school_admin");
  const supabase = await createClient();
  const stats = await loadTeacherStats(supabase);

  let rows: TeacherStat[] = stats.data ?? [];
  if (!stats.available) {
    // قبل 0006: القائمة الأساسية من profiles (RLS: معلمو مدرسة المدير فقط)
    const { data } = await supabase
      .from("profiles")
      .select("id, full_name, username, is_active, must_change_password")
      .eq("role", "teacher")
      .eq("school_id", profile.school_id!)
      .order("full_name");
    rows = (data ?? []).map((t) => ({ ...t, teacher_id: t.id, students: 0, documentation_rate: null, read_rate: null, completion_rate: null, last_log: null }));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">المعلمون</h1>
          <p className="text-sm text-muted">{countNoun(rows.length, TEACHERS)} · المعدلات لآخر 14 يومًا دراسيًا</p>
        </div>
        <Link href="/school/teachers/new" className={buttonClasses()}>
          <UserPlus className="h-5 w-5" aria-hidden />
          إضافة معلم
        </Link>
      </div>
      {!stats.available && <StatsUnavailable />}
      <SchoolTeachersTable rows={rows} />
    </div>
  );
}
