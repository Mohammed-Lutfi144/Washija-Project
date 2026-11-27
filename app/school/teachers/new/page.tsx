import type { Metadata } from "next";
import { createTeacher } from "@/app/actions/school";
import { BackLink } from "@/components/back-link";
import { TeacherAccountForm } from "@/components/teacher-account-form";
import { requireRole } from "@/lib/auth";

export const metadata: Metadata = { title: "إضافة معلم — وَشيجة" };

export default async function NewTeacherPage() {
  await requireRole("school_admin");
  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href="/school/teachers">المعلمون</BackLink>
      <h1 className="text-2xl font-bold">إضافة معلم</h1>
      <p className="mt-1 mb-6 text-muted">يُنشأ الحساب في مدرستك، ويدخل المعلم باسم المستخدم وكلمة مرور مؤقتة يغيّرها عند أول دخول.</p>
      <TeacherAccountForm action={createTeacher} />
    </div>
  );
}
