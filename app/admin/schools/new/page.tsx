import type { Metadata } from "next";
import { createSchoolWithAdmin } from "@/app/actions/admin";
import { BackLink } from "@/components/back-link";
import { SchoolAdminForm } from "@/components/school-admin-form";
import { requireRole } from "@/lib/auth";

export const metadata: Metadata = { title: "إنشاء مدرسة — وَشيجة" };

export default async function NewSchoolPage() {
  await requireRole("super_admin");
  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href="/admin/schools">المدارس</BackLink>
      <h1 className="text-2xl font-bold">إنشاء مدرسة</h1>
      <p className="mt-1 mb-6 text-muted">تُنشأ المدرسة وحساب مديرها معًا؛ وإن تعذّر إنشاء الحساب لا تُنشأ المدرسة.</p>
      <SchoolAdminForm action={createSchoolWithAdmin} withSchool submitLabel="إنشاء المدرسة وحساب المدير" />
    </div>
  );
}
