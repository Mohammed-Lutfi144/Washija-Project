/**
 * يثبت أن إعادة ضبط عرض الوكيل لا تمس أي صف خارج مدرسة العرض الخاصة به. قاعدة محلية فقط، بعد scripts/seed.ts:
 * node --conditions=react-server --import tsx --env-file=.env.local scripts/test-demo-isolation.ts
 * يقارن بصمة كل صف في كل جدول (وحسابات الدخول) قبل إعادة الضبط وبعدها، ثم يتأكد من الرفض عند وجود حساب غريب.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { createAccount } from "../lib/accounts/create";
import { AGENT_DEMO, AGENT_DEMO_EMAILS } from "../lib/agent/demo-accounts";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
assert(["127.0.0.1", "localhost"].includes(new URL(url).hostname), "Local only");
const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
const TABLES = ["schools", "profiles", "students", "guardian_links", "parent_invites", "parent_devices", "daily_logs", "home_activities", "activity_responses", "reports",
  "patterns", "pattern_runs", "alerts", "chat_messages", "knowledge_chunks", "audit_log", "student_skills", "skill_observations", "agent_runs", "intervention_plans"];
const reset = () => spawnSync(process.execPath, ["--conditions=react-server", "--import", "tsx", "scripts/skill-demo.ts", "--baseline"], { encoding: "utf8" });

async function snapshot() {
  const get = async (t: string) => { const { data, error } = await db.from(t).select("*").limit(1000); assert.equal(error, null, t); assert(data!.length < 1000); return data as Record<string, unknown>[]; };
  const all = Object.fromEntries(await Promise.all(TABLES.map(async t => [t, await get(t)]))) as Record<string, Record<string, unknown>[]>;
  const { data } = await db.auth.admin.listUsers({ perPage: 1000 });
  all.users = data.users.map(u => ({ id: u.id, email: u.email, updated_at: u.updated_at, app_metadata: u.app_metadata }));
  const own = new Set<unknown>([AGENT_DEMO.school.id]);
  for (const t of ["students", "profiles"]) for (const r of all[t]) if (r.school_id === AGENT_DEMO.school.id) own.add(r.id);
  for (const u of all.users) if (AGENT_DEMO_EMAILS.includes(u.email as string)) own.add(u.id);
  for (const r of all.student_skills) if (own.has(r.student_id)) own.add(r.id);
  // صف العرض: هو نفسه من العرض، أو يشير إلى شيء منه
  const rest = Object.fromEntries(Object.entries(all).map(([t, rows]) => [t, rows.filter(r => !Object.values(r).some(v => own.has(v))).map(r => createHash("sha256").update(JSON.stringify(r)).digest("hex")).sort()]));
  return { rest, demo: Object.values(all).flat().length - Object.values(rest).flat().length };
}

async function main() {
  const before = await snapshot();
  const count = Object.values(before.rest).flat().length;
  assert(before.rest.students.length >= 5 && before.rest.daily_logs.length > 50, "Run scripts/seed.ts first");
  for (let i = 0; i < 2; i++) { const r = reset(); assert.equal(r.status, 0, r.stderr); }
  const after = await snapshot();
  assert.deepEqual(after.rest, before.rest);

  const stranger = await createAccount(db, { email: "stranger@isolation.example", password: crypto.randomUUID(), role: "parent", full_name: "حساب غريب", school_id: AGENT_DEMO.school.id });
  try {
    const held = await snapshot();
    const refused = reset();
    assert.notEqual(refused.status, 0); // على Windows قد ينتهي process.exit برمز آخر
    assert.match(refused.stderr, /Refusing to reset, nothing was changed/);
    assert.deepEqual(await snapshot(), held);
  } finally {
    await db.auth.admin.deleteUser(stranger);
  }
  assert.equal(reset().status, 0);
  assert.deepEqual((await snapshot()).rest, before.rest);
  console.log(`Demo isolation passed: ${count} other rows unchanged after 3 resets (${after.demo} demo rows), unknown account refused`);
}
main().then(() => process.exit(0), e => { console.error(e); process.exit(1); });
