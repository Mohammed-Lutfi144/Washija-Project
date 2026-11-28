import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AuthShell } from "@/components/auth-shell";
import { getProfile, homeFor } from "@/lib/auth";
import { StartChooser } from "./start-chooser";

export const metadata: Metadata = { title: "وَشيجة", robots: { index: false } };

/**
 * نقطة بداية التطبيق (start_url في البيان، وما يفتحه تطبيق أندرويد من الأيقونة).
 * بجلسة ← منطقة الدور مباشرة. بلا جلسة ← اختيار: ولي أمر (رابط الدعوة) أو معلّمة/إدارة (/login).
 */
async function Start() {
  await connection();
  const p = await getProfile();
  if (p) {
    if (!p.active) redirect("/login?error=inactive");
    if (p.must_change_password && p.role !== "parent") redirect("/change-password");
    redirect(homeFor(p.role));
  }
  return <StartChooser />;
}

export default function StartPage() {
  return (
    <Suspense fallback={<AuthShell title="أهلًا بكم في وَشيجة">{null}</AuthShell>}>
      <Start />
    </Suspense>
  );
}
