import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type GuardianInfo = {
  parentId: string;
  name: string;
  relation: string | null;
  active: boolean;
  joinedAt: string | null;
  lastSeen: string | null;
  devices: number;
};

export type GuardianStatus = { guardians: GuardianInfo[]; pendingInviteExpires: string | null };

/**
 * حالة ولي الأمر لبطاقة صفحة الطالب. parent_invites و parent_devices لا يصل إليهما العميل،
 * فتُقرأ هنا بمفتاح الخدمة — يُستدعى فقط بعد التحقق (RLS) أن الطالب من طلاب المعلم.
 */
export async function loadGuardianStatus(admin: SupabaseClient, studentId: string): Promise<GuardianStatus> {
  const [{ data: links }, { data: pending }] = await Promise.all([
    admin.from("guardian_links").select("parent_id, relation, created_at, profiles(full_name, is_active)").eq("student_id", studentId),
    admin
      .from("parent_invites")
      .select("expires_at")
      .eq("student_id", studentId)
      .eq("kind", "join")
      .is("used_at", null)
      .is("revoked_at", null)
      .gt("expires_at", new Date().toISOString())
      .order("expires_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const ids = (links ?? []).map((l) => l.parent_id);
  const [{ data: devices }, { data: used }] = ids.length
    ? await Promise.all([
        admin.from("parent_devices").select("parent_id, first_seen, last_seen").in("parent_id", ids),
        admin.from("parent_invites").select("parent_id, used_at").in("parent_id", ids).eq("student_id", studentId).not("used_at", "is", null),
      ])
    : [{ data: [] }, { data: [] }];

  const guardians: GuardianInfo[] = (links ?? []).map((l) => {
    const p = l.profiles as unknown as { full_name: string; is_active: boolean } | null;
    const dv = (devices ?? []).filter((d) => d.parent_id === l.parent_id);
    const uses = (used ?? []).filter((u) => u.parent_id === l.parent_id).map((u) => u.used_at as string).sort();
    const firsts = dv.map((d) => d.first_seen as string).sort();
    const lasts = dv.map((d) => d.last_seen as string).sort();
    return {
      parentId: l.parent_id,
      name: p?.full_name || "ولي الأمر",
      relation: l.relation,
      active: p?.is_active ?? false,
      joinedAt: uses[0] ?? firsts[0] ?? (l.created_at as string),
      lastSeen: lasts.at(-1) ?? null,
      devices: dv.length,
    };
  });
  return { guardians, pendingInviteExpires: pending?.expires_at ?? null };
}
