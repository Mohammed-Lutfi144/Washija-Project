// شغّل التطبيق المحلي مع ENABLE_SKILL_AGENT=false، ثم:
// node --env-file=.env.local scripts/test-skill-disabled.mjs
import assert from "node:assert/strict";
import { BASE, close, errors, login, rows } from "./skill-ui-lib.mjs";

try {
  const [skill] = await rows("student_skills", "student_id");
  await Promise.all([["teacher", `/teacher/students/${skill.student_id}`, "آخر التوثيقات"], ["parent", "/parent", "لم يصل تقرير بعد"]].map(async ([role, path, old]) => {
    const page = await login(role);
    await page.goto(BASE + path, { waitUntil: "networkidle" });
    await page.getByText(old).first().waitFor();
    assert.equal(await page.getByRole("region", { name: "متابعة المهارة" }).count(), 0);
    assert.equal(await page.getByTestId("observation-form").count(), 0);
  }));
  assert.deepEqual(errors, []);
  console.log("Disabled feature passed: cards hidden, existing pages work");
} finally {
  await close();
}
