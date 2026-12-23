import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AUDIT_LABELS } from "@/lib/audit";

export type AuditRow = {
  id: string;
  created_at: string;
  action: string;
  label: string;
  actor: string;
  school: string | null;
  detail: string | null;
};

/** صفوف سجل التدقيق بصيغة قابلة للعرض. يُقرأ بصلاحيات المشرف الأعلى (RLS). */
export async function loadAudit(supabase: SupabaseClient, opts: { limit?: number; schoolId?: string; action?: string } = {}): Promise<AuditRow[]> {
  let q = supabase.from("audit_log").select("id, created_at, action, actor_id, school_id, meta").order("created_at", { ascending: false }).limit(opts.limit ?? 100);
  if (opts.schoolId) q = q.eq("school_id", opts.schoolId);
  if (opts.action) q = q.eq("action", opts.action);
  else q = q.not("action", "like", "demo.%"); // عدّاد مدرسة العرض وإعاداتها ليست أفعال إدارة
  const { data: rows } = await q;
  const list = rows ?? [];

  const actorIds = [...new Set(list.map((r) => r.actor_id).filter(Boolean))];
  const schoolIds = [...new Set(list.map((r) => r.school_id).filter(Boolean))];
  const [{ data: actors }, { data: schools }] = await Promise.all([
    actorIds.length ? supabase.from("profiles").select("id, username, full_name").in("id", actorIds) : Promise.resolve({ data: [] as { id: string; username: string | null; full_name: string }[] }),
    schoolIds.length ? supabase.from("schools").select("id, name").in("id", schoolIds) : Promise.resolve({ data: [] as { id: string; name: string }[] }),
  ]);
  const actorName = new Map((actors ?? []).map((a) => [a.id, a.username ?? a.full_name]));
  const schoolName = new Map((schools ?? []).map((s) => [s.id, s.name]));

  return list.map((r) => {
    const meta = (r.meta ?? {}) as Record<string, string>;
    return {
      id: r.id,
      created_at: r.created_at,
      action: r.action,
      label: AUDIT_LABELS[r.action] ?? r.action,
      actor: actorName.get(r.actor_id) ?? "حساب محذوف",
      school: r.school_id ? (schoolName.get(r.school_id) ?? meta.name ?? "مدرسة محذوفة") : null,
      detail: meta.username ? `@${meta.username}` : meta.role ?? null,
    };
  });
}
