/**
 * إنشاء المشرف الأعلى الأول (PLAN-ACCOUNTS 1.2) — من متغيرات البيئة لا من الواجهة.
 * التشغيل: npm run create-super-admin              (ينشئه إن لم يوجد)
 *          npm run create-super-admin -- --reset-password   (يضبط كلمة المرور من البيئة لحساب موجود)
 * يقرأ: SUPER_ADMIN_USERNAME, SUPER_ADMIN_PASSWORD (+ مفاتيح Supabase) من .env.local
 * لا يطبع كلمة المرور أبدًا.
 */
import { createClient } from "@supabase/supabase-js";
import { createAccount } from "../lib/accounts/create";
import { passwordProblem } from "../lib/accounts/password";
import { normalizeUsername, USERNAME_RE, usernameToEmail } from "../lib/accounts/username";

function need(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.error(`✗ Missing ${name} in .env.local`);
    process.exit(1);
  }
  return v;
}

async function main() {
  const username = normalizeUsername(need("SUPER_ADMIN_USERNAME"));
  const password = need("SUPER_ADMIN_PASSWORD");
  if (!USERNAME_RE.test(username)) {
    console.error("✗ SUPER_ADMIN_USERNAME: 4–24 lowercase letters, digits, '.' or '_'");
    process.exit(1);
  }
  const problem = passwordProblem(password);
  if (problem || password.length < 12) {
    console.error("✗ SUPER_ADMIN_PASSWORD must be at least 12 characters with letters and digits");
    process.exit(1);
  }

  const admin = createClient(need("NEXT_PUBLIC_SUPABASE_URL"), need("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: existing } = await admin.from("profiles").select("id, role").eq("username", username).maybeSingle();
  if (existing) {
    if (existing.role !== "super_admin") {
      console.error(`✗ Username "${username}" already belongs to a ${existing.role} account`);
      process.exit(1);
    }
    if (process.argv.includes("--reset-password")) {
      const { error } = await admin.auth.admin.updateUserById(existing.id, { password });
      if (error) throw error;
      await admin.from("profiles").update({ must_change_password: false, is_active: true }).eq("id", existing.id);
      await admin.from("audit_log").insert({ actor_id: existing.id, action: "password.reset", target_type: "profile", target_id: existing.id, meta: { via: "script" } });
      console.log(`✓ Password reset for super admin "${username}"`);
    } else {
      console.log(`• Super admin "${username}" already exists (use --reset-password to set the password from env)`);
    }
    return;
  }

  let id: string;
  try {
    id = await createAccount(admin, {
      email: usernameToEmail(username),
      password,
      role: "super_admin",
      full_name: "المشرف الأعلى",
      school_id: null,
      username,
    });
  } catch (e) {
    console.error("✗ Could not create the super admin:", e instanceof Error ? e.message : e, "— is migration 0004 applied?");
    process.exit(1);
  }
  await admin.from("audit_log").insert({ actor_id: id, action: "super_admin.create", target_type: "profile", target_id: id, meta: { via: "script" } });
  console.log(`✓ Super admin "${username}" created. Log in at /login with this username.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
