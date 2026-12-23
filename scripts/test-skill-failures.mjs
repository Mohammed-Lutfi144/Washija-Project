// كل فشل في الرحلة يظهر برسالة وزر إعادة، باللغتين. خادم محلي بنموذج محاكى:
// node --conditions=react-server --import tsx --env-file=.env.local scripts/test-skill-failures.mjs <ar|en>
import assert from "node:assert/strict";
import { dict } from "../lib/i18n/index.ts";
import { fixedId } from "../lib/agent/demo-reset.ts";
import { BASE, close, db, enterDemo, errors } from "./skill-ui-lib.mjs";

assert(["127.0.0.1", "localhost"].includes(new URL(BASE).hostname), "Local only");
const lang = process.argv[2] ?? "ar", t = dict(lang), phone = { width: 390, height: 844 };
const skill = fixedId("skill:layan"), student = fixedId("student:layan"); // ليان: لا تتعارض مع رحلة سامي
const retry = scope => scope.getByRole("button", { name: t.retry, exact: true });
const teacherId = (await db.from("students").select("teacher_id").eq("id", student).single()).data.teacher_id;
await db.from("agent_runs").delete().eq("student_skill_id", skill);
try {
  // 1. دخول فاشل
  const { page, enter } = await enterDemo("teacher", t, phone);
  await page.goto(BASE + "/demo?error=teacher");
  await page.getByTestId("sign-in-error").getByText(t.demo.signInFailed).waitFor();
  await retry(page.getByTestId("sign-in-error")).waitFor();
  // 2. دخول معلّق: رسالة خلال 12 ثانية وزر يعيد الصفحة
  await page.goto(BASE + "/demo");
  await page.route("**/demo*", r => r.request().method() === "POST" ? undefined : r.continue());
  await page.getByRole("button", { name: t.demo.teacher }).click();
  await page.getByTestId("slow-notice").getByText(t.messages.slow).waitFor();
  await page.unroute("**/demo*");
  await retry(page.getByTestId("slow-notice")).click();
  await page.getByTestId("slow-notice").waitFor({ state: "detached" });
  await enter();

  // 3. تشغيل توقف مع الخادم: يتحول من «يعمل الآن» إلى رسالة، والزر يكمله
  await page.goto(`${BASE}/teacher/agent/${student}`);
  await page.getByTestId("teacher-agent").waitFor();
  const old = await db.from("agent_runs").insert({ student_skill_id: skill, created_by: teacherId, trigger: "observation", input_key: "observation:stopped", started_at: new Date(Date.now() - 50_000).toISOString() });
  assert.equal(old.error, null);
  await page.locator("[data-testid=run-timeline][data-status=running]").first().waitFor();
  const stopped = page.getByTestId("run-stopped");
  await stopped.getByText(t.teacher.stopped).waitFor();
  await page.route("**/teacher/agent/**", r => r.request().method() === "POST" ? r.abort() : r.continue());
  await retry(stopped).click();
  const error = page.getByTestId("agent-error");
  await error.getByText(t.messages.network).waitFor();
  await page.unroute("**/teacher/agent/**");
  await retry(error).click();
  await page.locator("[data-testid=run-timeline][data-status=no_action]").first().waitFor();
  assert.equal((await db.from("agent_runs").select("id").eq("student_skill_id", skill)).data.length, 1);

  // 4. انقطاع التحديث المباشر
  await page.route("**/api/agent/pulse*", r => r.fulfill({ status: 503, body: "{}" }));
  await page.getByTestId("pulse-offline").getByText(t.messages.offline).waitFor({ timeout: 25_000 });
  await page.unroute("**/api/agent/pulse*");
  await page.getByTestId("pulse-offline").waitFor({ state: "detached" }); // يختفي وحده عند عودة الاتصال
  await page.route("**/api/agent/pulse*", r => r.fulfill({ status: 401, body: "{}" }));
  await page.getByTestId("pulse-offline").waitFor(); // جلسة منتهية: فورًا
  assert.deepEqual(errors, []);
  console.log(`Failures passed (${lang}): sign-in error, hanging sign-in, stopped run, lost connection, lost live updates`);
} finally {
  await db.from("agent_runs").delete().eq("student_skill_id", skill);
  await close();
}
