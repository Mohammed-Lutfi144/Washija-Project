// يثبت أن الكود لا يكسر قاعدة بلا 0010–0012 (حالة الإنتاج الحالية).
// التحضير محليًا: supabase db reset --version 0009 --no-seed ثم scripts/skill-demo.ts --core
// node --env-file=.env.local scripts/test-no-agent-schema.mjs <off|on>   مع SKILL_BASE_URL للخادم المناسب
import assert from "node:assert/strict";
import { BASE, close, db, errors, login, rows } from "./skill-ui-lib.mjs";

const mode = process.argv[2];
for (const t of ["student_skills", "skill_observations", "agent_runs", "intervention_plans"]) {
  assert.equal((await db.from(t).select("id").limit(1)).error?.code, "PGRST205", t + " must not exist");
}
const student = (await rows("students", "id, full_name")).find(s => s.full_name === "سامي").id;
const pages = {
  teacher: ["/teacher", `/teacher/students/${student}`, `/teacher/students/${student}/edit`, `/teacher/log/${student}`, "/teacher/patterns", "/teacher/students/new"],
  parent: ["/parent", "/parent/history", "/parent/assistant", "/parent/progress"],
};
try {
  await Promise.all(Object.entries(pages).map(async ([role, paths]) => {
    const page = await login(role);
    for (const path of paths) {
      const res = await page.goto(BASE + path, { waitUntil: "networkidle" });
      assert.equal(res.status(), 200, path);
      assert(new URL(page.url()).pathname === path, `${path} redirected to ${page.url()}`);
      assert.equal(await page.getByText(/Application error|Internal Server Error|This page couldn/).count(), 0, path);
      assert((await page.locator("main").innerText()).trim().length > 40, path + " is empty");
      if (mode === "off") assert.equal(await page.getByText(/مهارة نتابعها|وكيل تعميم/).count(), 0, path);
    }
    // صفحات الوكيل نفسها: غير موجودة عند الإطفاء، ورسالة لطيفة عند التشغيل بلا جداول
    for (const path of role === "teacher" ? ["/teacher/agent", `/teacher/agent/${student}`] : ["/parent/skill"]) {
      await page.goto(BASE + path, { waitUntil: "networkidle" });
      assert.equal(await page.getByText(/Application error|Internal Server Error/).count(), 0, path);
      if (mode === "off") await page.getByText(/404|could not be found|غير موجودة/).first().waitFor();
      else await page.getByText("تعذّر تحميل البيانات").first().waitFor();
    }
    if (mode === "off") assert.equal((await page.request.get(`${BASE}/api/agent/pulse?skill=${student}`)).status(), 404);
  }));
  assert.deepEqual(errors, []);
  console.log(`No-schema check passed (feature ${mode}): ${Object.values(pages).flat().length} pages`);
} finally { await close(); }
