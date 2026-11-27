import type { Metadata } from "next";
import { AuditTable } from "@/components/audit-table";
import { loadAudit } from "@/lib/admin/audit-view";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "سجل التدقيق — وَشيجة" };

export default async function AuditPage() {
  await requireRole("super_admin");
  const rows = await loadAudit(await createClient(), { limit: 200 });
  return (
    <div>
      <h1 className="text-2xl font-bold">سجل التدقيق</h1>
      <p className="mt-1 mb-6 text-sm text-muted">من فعل ماذا ومتى. لا يحتوي كلمات مرور ولا روابط دعوة ولا بيانات أطفال. آخر 200 عملية.</p>
      <AuditTable rows={rows} />
    </div>
  );
}
