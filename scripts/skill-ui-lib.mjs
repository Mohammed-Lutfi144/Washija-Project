// أدوات مشتركة لاختبار المتصفح على نسخة محلية فقط (Supabase محلي + Next على 127.0.0.1).
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createClient } from "@supabase/supabase-js";

const { chromium } = createRequire(new URL("./demo-video/package.json", import.meta.url))("playwright-core");
export const BASE = process.env.SKILL_BASE_URL ?? "http://127.0.0.1:3100";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
for (const u of [BASE, url]) assert(["127.0.0.1", "localhost"].includes(new URL(u).hostname), "Local only");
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

let browser;
export const errors = [];
export async function login(role, viewport = { width: 1280, height: 900 }) {
  browser ??= await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({ viewport, locale: "ar" });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on("pageerror", e => errors.push(role + ": " + e.message));
  await page.goto(BASE + "/login");
  await page.getByRole("button", { name: role === "teacher" ? "ادخل كمعلم" : "ادخل كولي أمر" }).click();
  await page.waitForURL("**/" + role);
  return page;
}
export const close = () => browser?.close();
export async function noOverflow(page, label) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert(extra <= 0, `${label}: overflow ${extra}px`);
}
