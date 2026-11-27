"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProfile, homeFor, type Role } from "@/lib/auth";
import { fieldErrors, joinSchema, loginSchema, signupSchema } from "@/lib/validation";

export type FormState = {
  error?: string;
  fields?: Record<string, string>;
  message?: string;
} | null;

const DEMO_ACCOUNTS: Record<Role, string> = {
  teacher: "teacher@demo.washeeja",
  parent: "parent1@demo.washeeja",
};

function friendlyAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) return "البريد أو كلمة المرور غير صحيحة.";
  if (m.includes("email not confirmed")) return "لم يُؤكَّد البريد بعد، افتح رسالة التأكيد في بريدك.";
  if (m.includes("already registered") || m.includes("already been registered")) return "هذا البريد مسجّل مسبقًا، جرّب تسجيل الدخول.";
  if (m.includes("rate limit")) return "محاولات كثيرة، انتظر قليلًا ثم حاول مجددًا.";
  return "تعذّر إتمام العملية الآن، حاول مرة أخرى.";
}

/** يسمح فقط بمسارات داخلية لتجنّب إعادة التوجيه لمواقع خارجية. */
function safeNext(next: FormDataEntryValue | null): string | null {
  const v = typeof next === "string" ? next : "";
  return v.startsWith("/") && !v.startsWith("//") ? v : null;
}

async function redirectHome(next: string | null): Promise<never> {
  const profile = await getProfile();
  if (!profile) redirect("/login");
  const home = homeFor(profile.role);
  redirect(next && next.startsWith(home) ? next : home);
}

export async function signIn(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: friendlyAuthError(error.message) };

  return redirectHome(safeNext(formData.get("next")));
}

export async function demoSignIn(formData: FormData): Promise<void> {
  const role: Role = formData.get("role") === "parent" ? "parent" : "teacher";
  const password = process.env.DEMO_PASSWORD;
  if (!password) redirect("/login?error=demo");

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: DEMO_ACCOUNTS[role], password });
  if (error) redirect("/login?error=demo");

  redirect(homeFor(role));
}

export async function signUp(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = signupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };
  const { email, password, full_name, role } = parsed.data;

  const origin = (await headers()).get("origin") ?? "";
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { role, full_name },
      emailRedirectTo: `${origin}/auth/confirm`,
    },
  });
  if (error) return { error: friendlyAuthError(error.message) };

  // إن كان تأكيد البريد مفعّلًا فلا جلسة بعد
  if (!data.session) {
    return { message: "أرسلنا رسالة تأكيد إلى بريدك، افتحها لإكمال التسجيل." };
  }
  redirect(role === "parent" ? "/join" : "/teacher");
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
