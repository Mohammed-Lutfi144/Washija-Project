import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { updateStudent } from "@/app/actions/students";
import { BackLink } from "@/components/back-link";
import { StudentForm } from "@/components/student-form";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "تعديل ملف الطالب — وَشيجة" };

export default async function EditStudentPage({ params }: PageProps<"/teacher/students/[id]/edit">) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: s } = await supabase
    .from("students")
    .select("full_name, birth_date, gender, enrollment_date, need_type, need_level, communication_mode, iep_goals, strengths, interests, triggers, sensory_notes, health_notes, guardian_name, guardian_relation")
    .eq("id", id)
    .maybeSingle();
  if (!s) notFound();

  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href={`/teacher/students/${id}`}>ملف {s.full_name}</BackLink>
      <h1 className="mb-6 text-2xl font-bold">تعديل ملف {s.full_name}</h1>
      <StudentForm action={updateStudent.bind(null, id)} submitLabel="حفظ التعديلات" initial={{ ...s, iep_goals: s.iep_goals ?? [] }} />
    </div>
  );
}
