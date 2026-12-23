// أدوات مشتركة لاختبار المتصفح على نسخة محلية فقط.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { assertSafeTarget } from "./safe-target.mjs";

const { chromium } = createRequire(new URL("./demo-video/package.json", import.meta.url))("playwright-core");
export const BASE = process.env.SKILL_BASE_URL ?? "http://127.0.0.1:3100";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
for (const u of [BASE, url]) assertSafeTarget(u);
export const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
export const userClient = async email => {
  const c = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: process.env.DEMO_PASSWORD });
  assert.equal(error, null);
  return c;
};
export async function rows(table, columns = "*") {
  const { data, error } = await db.from(table).select(columns);
  assert.equal(error, null, table + ": " + error?.message);
  return data;
}

/** طلاب مدرسة عرض الوكيل وحدها، فلا يلمس الاختبار طالبًا آخر يحمل الاسم نفسه. */
export async function demoStudents() {
  const { data, error } = await db.from("students").select("id, full_name").eq("school_id", "a9e27000-0000-4000-8000-000000000001");
  assert.equal(error, null);
  return data;
}

let browser;
export const errors = [];
export async function login(role, viewport = { width: 1280, height: 900 }) {
  browser ??= await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({ viewport, locale: "ar" });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on("pageerror", e => errors.push(role + ": " + e.message));
  // جلسة مباشرة لحسابات عرض الوكيل: أزرار صفحة الدخول تفتح «مدرسة العرض» القديمة
  const jar = [];
  const auth = createServerClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { cookies: { getAll: () => [], setAll: list => jar.push(...list) } });
  const { error } = await auth.auth.signInWithPassword({ email: role === "teacher" ? "agent.teacher@washijah-users.example" : "family1@agent-demo.example", password: process.env.DEMO_PASSWORD });
  assert.equal(error, null);
  await context.addCookies(jar.filter(c => c.value).map(c => ({ name: c.name, value: c.value, url: BASE })));
  await page.goto(BASE + "/" + role);
  await page.waitForURL("**/" + role);
  return page;
}
/** دخول من صفحة العرض بلغة محددة. يعيد الصفحة بعد وصولها إلى منطقة الوكيل. */
export async function enterDemo(role, t, viewport) {
  browser ??= await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({ viewport, locale: "ar", deviceScaleFactor: 2 });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  page.on("pageerror", e => errors.push(role + ": " + e.message));
  await page.goto(BASE + "/demo");
  if (t.appName === "Washijah") await page.getByRole("button", { name: "Switch to English" }).click();
  await page.getByRole("heading", { name: t.demo.title }).waitFor();
  return { page, enter: async () => { await page.getByRole("button", { name: t.demo[role] }).click(); await page.waitForURL(role === "teacher" ? "**/teacher/agent" : "**/parent/skill"); } };
}
/** إغلاق Chrome يعلق أحيانًا بعد نجاح الاختبار: نمهله خمس ثوانٍ ثم ننهي العملية (Playwright ينهي Chrome معها). */
export const close = () => Promise.race([browser?.close(), new Promise(r => setTimeout(() => { setImmediate(() => process.exit(process.exitCode)); r(); }, 5_000).unref())]);
export async function noOverflow(page, label) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert(extra <= 0, `${label}: overflow ${extra}px`);
}
