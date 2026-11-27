import type { Metadata } from "next";
import { createStudent } from "@/app/actions/students";
import { BackLink } from "@/components/back-link";
import { StudentForm } from "@/components/student-form";
import { todayISO } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "إضافة طالب — وَشيجة" };

export default async function NewStudentPage() {
  await createClient(); // يحدد وقت الطلب قبل قراءة تاريخ اليوم
  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href="/teacher">طلابي</BackLink>
      <h1 className="text-2xl font-bold">إضافة طالب</h1>
      <p className="mt-1 mb-6 text-muted">الحقول الإلزامية: الاسم وتاريخ الميلاد ونوع الاحتياج. يمكنك إكمال الباقي لاحقًا.</p>
      <StudentForm
        action={createStudent}
        submitLabel="حفظ الطالب وإنشاء رمز الدعوة"
        initial={{
          full_name: "",
          birth_date: "",
          gender: null,
          enrollment_date: todayISO(),
          need_type: "",
          need_level: null,
          communication_mode: null,
          iep_goals: [],
          strengths: null,
          interests: null,
          triggers: null,
          sensory_notes: null,
          health_notes: null,
        }}
      />
    </div>
  );
}
