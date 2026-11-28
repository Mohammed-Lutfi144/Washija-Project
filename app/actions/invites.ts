"use server";

import { randomBytes, randomUUID } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ParentLink } from "@/app/actions/students";
import { createAccount } from "@/lib/accounts/create";
import { AUTH_EMAIL_DOMAIN } from "@/lib/accounts/username";
import { logAudit } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { appBaseUrl, DEVICE_COOKIE, deviceLabel, hashToken, issueInvite, lookupInvite, TOKEN_RE } from "@/lib/invites";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/* ============================ المعلم: إصدار رابط ============================ */

export type IssueState = { ok: true; link: ParentLink } | { ok: false; error: string } | null;

/**
 * رابط دعوة جديد (join) أو رابط دخول جديد لولي أمر موجود (relogin).
 * يتحقق أن الطالب من طلاب المعلم (RLS)، ويُبطل الرابط السابق من النوع نفسه.
 */
export async function issueParentLink(studentId: string, kind: "join" | "relogin", parentId?: string): Promise<IssueState> {
  const me = await requireRole("teacher");
  const supabase = await createClient();
  const { data: s } = await supabase.from("students").select("id, school_id, full_name, guardian_name").eq("id", studentId).maybeSingle();
  if (!s) return { ok: false, error: "لم نجد هذا الطالب ضمن طلابك." };

  const admin = createAdminClient();
  let guardianName = s.guardian_name ?? "";
  if (kind === "relogin") {
    if (!parentId) return { ok: false, error: "اختر ولي الأمر." };
    const { data: link } = await admin.from("guardian_links").select("parent_id, profiles(full_name)").eq("student_id", studentId).eq("parent_id", parentId).maybeSingle();
    if (!link) return { ok: false, error: "ولي الأمر غير مرتبط بهذا الطالب." };
    guardianName = (link.profiles as unknown as { full_name: string } | null)?.full_name || guardianName;
  }

  try {
    const res = await issueInvite(admin, {
      studentId,
      schoolId: s.school_id,
      kind,
      parentId: parentId ?? null,
      createdBy: me.id,
      baseUrl: appBaseUrl((await headers()).get("origin")),
    });
    await logAudit(admin, { actor_id: me.id, school_id: s.school_id, action: "invite.create", target_type: "student", target_id: studentId, meta: { kind } });
    return { ok: true, link: { ...res, guardianName, childName: s.full_name, kind } };
  } catch {
    return { ok: false, error: "تعذّر إنشاء الرابط الآن، حاول مرة أخرى." };
  }
}

/* ============================ ولي الأمر: استهلاك الرابط ============================ */

const randomSecret = () => randomBytes(32).toString("base64url");

async function registerDevice(admin: ReturnType<typeof createAdminClient>, parentId: string) {
  const jar = await cookies();
  let deviceId = jar.get(DEVICE_COOKIE)?.value;
  if (!deviceId || !/^[A-Za-z0-9_-]{20,64}$/.test(deviceId)) deviceId = randomBytes(18).toString("base64url");
  jar.set(DEVICE_COOKIE, deviceId, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 400 * 24 * 60 * 60 });
  const label = deviceLabel((await headers()).get("user-agent"));
  const now = new Date().toISOString();
  const { error } = await admin
    .from("parent_devices")
    .upsert({ parent_id: parentId, device_hash: hashToken(deviceId), label, last_seen: now }, { onConflict: "parent_id,device_hash" });
  if (error) console.error("[invite] device register failed:", error.message.slice(0, 80));
}

/**
 * الضغط على «ادخل إلى وَشيجة» (POST) — الاستهلاك الذري ثم الدخول (PLAN-ACCOUNTS 4-ب):
 *  1. used_at = now() بشرط used_at is null وغير مُبطل وغير منتهٍ (محاولة ثانية لا تجد صفًا).
 *  2. join: ولي أمر مسجَّل من المدرسة نفسها ← يُربط الطفل بحسابه؛ وإلا ← حساب داخلي جديد.
 *     relogin: كلمة مرور عشوائية جديدة للحساب الموجود.
 *  3. تسجيل الدخول من الخادم بكلمة المرور التي في الذاكرة فقط، ثم تُنسى.
 */
export async function redeemInvite(token: string): Promise<void> {
  if (!TOKEN_RE.test(token)) redirect(`/i/${encodeURIComponent(token)}`);
  const admin = createAdminClient();
  const check = await lookupInvite(admin, token);
  if (check.status !== "valid") redirect(`/i/${token}`);
  const { student } = check;

  const now = new Date().toISOString();
  const { data: inv } = await admin
    .from("parent_invites")
    .update({ used_at: now })
    .eq("token_hash", hashToken(token))
    .is("used_at", null)
    .is("revoked_at", null)
    .gt("expires_at", now)
    .select("id, school_id, student_id, parent_id, kind")
    .maybeSingle();
  if (!inv) redirect(`/i/${token}`); // سبقه استهلاك آخر

  const supabase = await createClient();
  let email: string;
  let password: string;
  let parentId: string;
  try {
    if (inv.kind === "relogin") {
      parentId = inv.parent_id!;
      const { data: p } = await admin.from("profiles").select("role, is_active, school_id").eq("id", parentId).maybeSingle();
      const { data: link } = await admin.from("guardian_links").select("parent_id").eq("student_id", inv.student_id).eq("parent_id", parentId).maybeSingle();
      if (!p || p.role !== "parent" || !p.is_active || p.school_id !== inv.school_id || !link) throw new Error("relogin_target_invalid");
      const { data: u } = await admin.auth.admin.getUserById(parentId);
      email = u.user!.email!;
      password = randomSecret();
      const { error } = await admin.auth.admin.updateUserById(parentId, { password });
      if (error) throw error;
    } else {
      // ولي أمر مسجَّل الدخول من المدرسة نفسها؟ يُربط الطفل بحسابه دون حساب جديد
      const { data: claims } = await supabase.auth.getClaims();
      const current = claims?.claims.sub;
      const { data: me } = current ? await admin.from("profiles").select("id, role, school_id, is_active").eq("id", current).maybeSingle() : { data: null };
      if (me && me.role === "parent" && me.is_active && me.school_id === inv.school_id) {
        await admin.from("guardian_links").upsert({ student_id: inv.student_id, parent_id: me.id, relation: student.guardian_relation }, { onConflict: "student_id,parent_id" });
        await admin.from("parent_invites").update({ parent_id: me.id }).eq("id", inv.id);
        await registerDevice(admin, me.id);
        await logAudit(admin, { actor_id: me.id, school_id: inv.school_id, action: "invite.redeem", target_type: "invite", target_id: inv.id, meta: { kind: "join", existing_parent: true } });
        redirect("/parent");
      }
      email = `parent.${randomUUID()}@${AUTH_EMAIL_DOMAIN}`;
      password = randomSecret();
      parentId = await createAccount(admin, {
        email,
        password,
        role: "parent",
        full_name: student.guardian_name || "ولي الأمر",
        school_id: inv.school_id,
      });
      const { error } = await admin.from("guardian_links").insert({ student_id: inv.student_id, parent_id: parentId, relation: student.guardian_relation });
      if (error) {
        await admin.auth.admin.deleteUser(parentId);
        throw error;
      }
      await admin.from("parent_invites").update({ parent_id: parentId }).eq("id", inv.id);
    }

    // تسجيل الدخول من الخادم (يضبط ملفات الجلسة)، ثم تُنسى كلمة المرور
    await supabase.auth.signOut({ scope: "local" });
    const { error: signErr } = await supabase.auth.signInWithPassword({ email, password });
    if (signErr) throw signErr;
  } catch (err) {
    if (err && typeof err === "object" && "digest" in err) throw err; // redirect()
    // تراجع: الرابط يبقى صالحًا ليحاول ولي الأمر مرة أخرى
    await admin.from("parent_invites").update({ used_at: null }).eq("id", inv.id);
    console.error("[invite] redeem failed:", err instanceof Error ? err.message.slice(0, 80) : "unknown");
    redirect(`/i/${token}?error=1`);
  }

  await registerDevice(admin, parentId);
  await logAudit(admin, { actor_id: parentId, school_id: inv.school_id, action: "invite.redeem", target_type: "invite", target_id: inv.id, meta: { kind: inv.kind } });
  redirect("/parent");
}

/* ============================ ولي الأمر: آخر ظهور ============================ */

const SEEN_COOKIE = "wsh_seen";

/** يحدّث «آخر ظهور» لجهاز ولي الأمر مرة كل ساعة على الأكثر (يُستدعى عند فتح واجهته). */
export async function touchParentDevice(): Promise<void> {
  const jar = await cookies();
  const last = Number(jar.get(SEEN_COOKIE)?.value ?? 0);
  if (Date.now() - last < 60 * 60 * 1000) return;
  const me = await requireRole("parent");
  await registerDevice(createAdminClient(), me.id);
  jar.set(SEEN_COOKIE, String(Date.now()), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 400 * 24 * 60 * 60 });
}
