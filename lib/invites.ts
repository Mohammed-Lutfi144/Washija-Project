import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * روابط دعوة أولياء الأمور (PLAN-ACCOUNTS 1.4):
 *  - الرمز 32 بايت عشوائية (base64url) يُعرض في الرابط فقط؛ القاعدة تحفظ SHA-256 له.
 *  - صلاحية 7 أيام، ويُستهلك مرة واحدة (شرط used_at is null ذري عند الاستهلاك).
 *  - إنشاء رابط جديد يُبطل الرابط النشط السابق من النوع نفسه.
 *  - البحث بالبصمة (لا بالرمز) فلا يقارن الخادم الرمز نصيًا بقيمة مخزنة.
 */
export const INVITE_TTL_DAYS = 7;
export const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

export const newToken = () => randomBytes(32).toString("base64url");
export const hashToken = (token: string) => createHash("sha256").update(token, "utf8").digest("hex");

export function appBaseUrl(fallbackOrigin?: string | null): string {
  return (process.env.NEXT_PUBLIC_APP_URL || fallbackOrigin || "").replace(/\/$/, "");
}

export type InviteKind = "join" | "relogin";

export async function issueInvite(
  admin: SupabaseClient,
  o: { studentId: string; schoolId: string; kind: InviteKind; parentId?: string | null; createdBy: string; baseUrl: string },
): Promise<{ url: string; expiresAt: string }> {
  // إبطال الرابط النشط السابق (للطالب ونوع الرابط، ولولي الأمر نفسه في relogin)
  let revoke = admin
    .from("parent_invites")
    .update({ revoked_at: new Date().toISOString() })
    .eq("student_id", o.studentId)
    .eq("kind", o.kind)
    .is("used_at", null)
    .is("revoked_at", null);
  if (o.kind === "relogin" && o.parentId) revoke = revoke.eq("parent_id", o.parentId);
  await revoke;

  const token = newToken();
  const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 864e5).toISOString();
  const { error } = await admin.from("parent_invites").insert({
    school_id: o.schoolId,
    student_id: o.studentId,
    parent_id: o.kind === "relogin" ? o.parentId : null,
    kind: o.kind,
    token_hash: hashToken(token),
    created_by: o.createdBy,
    expires_at: expiresAt,
  });
  if (error) throw new Error("invite_create_failed");
  return { url: `${o.baseUrl}/i/${token}`, expiresAt };
}

export type InviteLookup =
  | { status: "valid"; invite: InviteRow; student: { full_name: string; guardian_name: string | null; guardian_relation: string | null } }
  | { status: "invalid" | "expired" | "used" | "revoked" };

export type InviteRow = {
  id: string;
  school_id: string;
  student_id: string;
  parent_id: string | null;
  kind: InviteKind;
  expires_at: string;
  used_at: string | null;
  revoked_at: string | null;
};

/** فحص الرابط دون استهلاكه (GET ومعاينات واتساب). */
export async function lookupInvite(admin: SupabaseClient, token: string): Promise<InviteLookup> {
  if (!TOKEN_RE.test(token)) return { status: "invalid" };
  const { data: inv } = await admin
    .from("parent_invites")
    .select("id, school_id, student_id, parent_id, kind, expires_at, used_at, revoked_at")
    .eq("token_hash", hashToken(token))
    .maybeSingle<InviteRow>();
  if (!inv) return { status: "invalid" };
  if (inv.used_at) return { status: "used" };
  if (inv.revoked_at) return { status: "revoked" };
  if (new Date(inv.expires_at).getTime() <= Date.now()) return { status: "expired" };
  const { data: student } = await admin.from("students").select("full_name, guardian_name, guardian_relation").eq("id", inv.student_id).maybeSingle();
  if (!student) return { status: "invalid" };
  return { status: "valid", invite: inv, student };
}

/** وصف مختصر للجهاز من User-Agent (للمتابعة فقط، مثل: Android · واتساب). */
export function deviceLabel(ua: string | null): string {
  const u = ua ?? "";
  const os = /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) ? "iPad" : /Android/.test(u) ? "Android" : /Windows/.test(u) ? "Windows" : /Mac OS X/.test(u) ? "Mac" : /Linux/.test(u) ? "Linux" : "جهاز";
  const app = /WhatsApp/i.test(u)
    ? "واتساب"
    : /FBAN|FBAV|Instagram/i.test(u)
      ? "تطبيق تواصل"
      : /EdgA?\//.test(u)
        ? "Edge"
        : /SamsungBrowser/.test(u)
          ? "Samsung"
          : /CriOS|Chrome\//.test(u)
            ? "Chrome"
            : /FxiOS|Firefox\//.test(u)
              ? "Firefox"
              : /Safari\//.test(u)
                ? "Safari"
                : "متصفح";
  return `${os} · ${app}`;
}

export const DEVICE_COOKIE = "wsh_device";
