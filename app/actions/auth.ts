"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { clearLoginFailures, isLoginBlocked, recordLoginFailure } from "@/lib/accounts/rate-limit";
import { passwordProblem } from "@/lib/accounts/password";
import { usernameSchema, usernameToEmail } from "@/lib/accounts/username";
import { AGENT_DEMO } from "@/lib/agent/demo-accounts";
import { skillAgentEnabled } from "@/lib/agent/enabled";
import { homeFor, PROFILE_COLUMNS, profileFromRow, type ProfileRow, type Role } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors, joinSchema } from "@/lib/validation";

export type FormState = {
  error?: string;
  fields?: Record<string, string>;
  message?: string;
} | null;

/** رسالة عامة واحدة لا تكشف إن كان اسم المستخدم موجودًا (PLAN-ACCOUNTS 7). */
const GENERIC_LOGIN_ERROR = "بيانات الدخول غير صحيحة.";

const loginSchema = z.object({
  username: usernameSchema,
  password: z.string().min(1).max(200),
});

/** يسمح فقط بمسارات داخلية لتجنّب إعادة التوجيه لمواقع خارجية. */
function safeNext(next: FormDataEntryValue | null): string | null {
  const v = typeof next === "string" ? next : "";
  return v.startsWith("/") && !v.startsWith("//") ? v : null;
}

async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

/** الدخول باسم المستخدم وكلمة المرور (المشرف الأعلى، مدير المدرسة، المعلم). */
export async function signIn(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({ username: formData.get("username") ?? "", password: formData.get("password") ?? "" });
  if (!parsed.success) return { error: GENERIC_LOGIN_ERROR };
  const { username, password } = parsed.data;

  const ip = await clientIp();
  if (isLoginBlocked(username, ip)) {
    return { error: "محاولات كثيرة غير ناجحة. انتظر ربع ساعة ثم حاول مجددًا." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email: usernameToEmail(username), password });
  if (error || !data.user) {
    recordLoginFailure(username, ip);
    return { error: GENERIC_LOGIN_ERROR };
  }

  const { data: row } = await supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", data.user.id).maybeSingle<ProfileRow>();
  const profile = row ? profileFromRow(row) : null;
  // أولياء الأمور يدخلون برابط الدعوة فقط، وحساب بلا ملف (تسجيل عام) لا صلاحية له
  if (!profile || profile.role === "parent") {
    await supabase.auth.signOut();
    recordLoginFailure(username, ip);
    return { error: GENERIC_LOGIN_ERROR };
  }
  if (!profile.active) {
    await supabase.auth.signOut();
    return { error: "هذا الحساب أو مدرسته موقوف حاليًا. تواصل مع الإدارة." };
  }

  clearLoginFailures(username);
  if (profile.must_change_password) redirect("/change-password");
  const home = homeFor(profile.role);
  const next = safeNext(formData.get("next"));
  redirect(next && next.startsWith(home) ? next : home);
}

const DEMO_ACCOUNTS: Record<"teacher" | "parent", () => string> = {
  teacher: () => usernameToEmail("demo.teacher"),
  parent: () => "parent1@demo.washeeja",
};

/** الدخول التجريبي السريع بحسابات العرض (كلمة المرور من الخادم فقط). */
export async function demoSignIn(formData: FormData): Promise<void> {
  const role: Role = formData.get("role") === "parent" ? "parent" : "teacher";
  const password = process.env.DEMO_PASSWORD;
  if (!password) redirect("/login?error=demo");

  const supabase = await createClient();
  const agent = formData.get("next") === "agent" && skillAgentEnabled();
  const email = agent ? (role === "teacher" ? AGENT_DEMO.teacher : AGENT_DEMO.parent) : DEMO_ACCOUNTS[role]();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect(agent ? `/demo?error=${role}` : "/login?error=demo");

  // صفحة عرض الوكيل ترسل next=agent. وجهتان ثابتتان فقط
  if (agent) redirect(role === "teacher" ? "/teacher/agent" : "/parent/skill");
  redirect(homeFor(role));
}

const changeSchema = z
  .object({ password: z.string(), confirm: z.string() })
  .superRefine((v, ctx) => {
    const problem = passwordProblem(v.password);
    if (problem) ctx.addIssue({ code: "custom", path: ["password"], message: problem });
    if (v.password !== v.confirm) ctx.addIssue({ code: "custom", path: ["confirm"], message: "كلمتا المرور غير متطابقتين" });
  });

/** تغيير كلمة المرور (إجباري عند أول دخول، القسم 1.1). */
export async function changePassword(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = changeSchema.safeParse({ password: formData.get("password") ?? "", confirm: formData.get("confirm") ?? "" });
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims.sub;
  if (!uid) redirect("/login");

  const { data: row } = await supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", uid).maybeSingle<ProfileRow>();
  const profile = row ? profileFromRow(row) : null;
  if (!profile || !profile.active || profile.role === "parent") redirect("/login?error=inactive");

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    const same = /different from the old|same.*password/i.test(error.message);
    return { fields: { password: same ? "اختر كلمة مرور مختلفة عن الحالية" : "تعذّر تغيير كلمة المرور الآن، حاول مرة أخرى." } };
  }

  // العلم must_change_password لا يملك المستخدم تعديله (RLS)؛ يُرفع من الخادم بعد نجاح التغيير
  const admin = createAdminClient();
  await admin.from("profiles").update({ must_change_password: false }).eq("id", uid);
  await admin.from("audit_log").insert({ actor_id: uid, school_id: profile.school_id, action: "password.change", target_type: "profile", target_id: uid });

  redirect(homeFor(profile.role));
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

export async function joinWithInvite(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = joinSchema.safeParse({
    code: formData.get("code") ?? "",
    relation: formData.get("relation") || undefined,
  });
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.rpc("join_with_invite", {
    code: parsed.data.code,
    relation: parsed.data.relation ?? null,
  });
  if (error) {
    if (error.message.includes("invalid_invite_code")) {
      return { fields: { code: "لم نجد طالبًا بهذا الرمز، تأكد منه مع المعلم." } };
    }
    if (error.message.includes("only_parents_can_join")) {
      return { error: "الانضمام برمز الدعوة متاح لأولياء الأمور فقط." };
    }
    return { error: "تعذّر الربط الآن، حاول مرة أخرى." };
  }
  redirect("/parent");
}
