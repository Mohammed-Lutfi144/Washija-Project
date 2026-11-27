import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/** أوصاف عربية لأفعال سجل التدقيق (PLAN-ACCOUNTS 4). */
export const AUDIT_LABELS: Record<string, string> = {
  "school.create": "إنشاء مدرسة",
  "school.deactivate": "إيقاف مدرسة",
  "school.activate": "تفعيل مدرسة",
  "user.create": "إنشاء حساب",
  "user.deactivate": "إيقاف حساب",
  "user.activate": "تفعيل حساب",
  "password.reset": "إعادة تعيين كلمة المرور",
  "password.change": "تغيير كلمة المرور",
  "super_admin.create": "إنشاء المشرف الأعلى",
  "invite.create": "إنشاء رابط دعوة",
  "invite.redeem": "استخدام رابط دعوة",
  "students.transfer": "نقل طلاب إلى معلم آخر",
};

export type AuditEntry = {
  actor_id: string;
  school_id?: string | null;
  action: keyof typeof AUDIT_LABELS | string;
  target_type?: string;
  target_id?: string;
  /** وصفي فقط: بلا كلمات مرور ولا رموز ولا بيانات أطفال */
  meta?: Record<string, string | number | boolean | null>;
};

/** يكتب في audit_log بمفتاح الخدمة. لا يُفشل العملية الأصلية إن تعذّر التسجيل. */
export async function logAudit(admin: SupabaseClient, e: AuditEntry) {
  const { error } = await admin.from("audit_log").insert({
    actor_id: e.actor_id,
    school_id: e.school_id ?? null,
    action: e.action,
    target_type: e.target_type ?? null,
    target_id: e.target_id ?? null,
    meta: e.meta ?? null,
  });
  if (error) console.error("[audit] insert failed:", error.message);
}
