// قبول 2.3 على Supabase محلي بعد scripts/skill-demo.ts (بلا خيار):
// node --env-file=.env.local scripts/test-skill-ui.mjs [مجلد اللقطات]
import assert from "node:assert/strict";
import { close, errors, login, noOverflow, rows, userClient, BASE } from "./skill-ui-lib.mjs";

const shots = process.argv[2];
// داخل main: أثناء البث يحمل React نسخة مخفية خارجه للحظة
const form = page => page.getByRole("main").getByTestId("observation-form");
const saveButton = page => form(page).getByRole("button", { name: "حفظ الملاحظة" });
const saved = async page => { await page.getByTestId("save-result").getByText("تم حفظ الملاحظة.").waitFor(); };
const last = page => page.getByRole("main").getByTestId("last-observation");
const shot = (page, name) => shots && page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });

async function teacherFlow(student) {
  const page = await login("teacher");
  await page.goto(`${BASE}/teacher/agent/${student}`);
  await form(page).waitFor();
  const fill = async (o, i, p) => {
    for (const [k, v] of Object.entries({ opportunities: o, independent: i, prompted: p })) await form(page).locator(`[name=${k}]`).fill(String(v));
  };
  await form(page).locator("[name=context]").fill("اللعب بالمكعبات");
  for (const bad of [[10, 10, 1], [-1, 0, 0], [0, 0, 0], [10.5, 1, 0]]) {
    await fill(...bad);
    assert(await saveButton(page).isDisabled(), "invalid " + bad);
  }
  await fill(10, 9, 1);
  // انقطاع الشبكة: تبقى المدخلات ثم تنجح إعادة المحاولة بسجل واحد
  await page.route("**/teacher/agent/**", r => r.request().method() === "POST" ? r.abort() : r.continue());
  await saveButton(page).click();
  await page.getByTestId("save-result").getByText("تعذّر الاتصال").waitFor();
  assert.equal(await form(page).locator("[name=independent]").inputValue(), "9");
  await page.unroute("**/teacher/agent/**");
  await saveButton(page).click();
  await saved(page);
  await page.reload();
  await last(page).getByText("الفرص 10 · باستقلالية 9 · بعد تلميح 1 · لم تُستخدم المهارة 0").waitFor();
  await noOverflow(page, "teacher 1280");
  await shot(page, "2.3-teacher");
}

async function parentFlow() {
  const page = await login("parent", { width: 360, height: 780 });
  await page.goto(BASE + "/parent/skill");
  await form(page).waitFor();
  const add = async (name, n) => { for (let i = 0; i < n; i++) await form(page).getByRole("button", { name, exact: true }).click(); };
  await add("استخدمها بنفسه", 3);
  await add("استخدمها بعد تلميح", 5);
  await add("لم يستخدمها", 2);
  await form(page).locator("[name=context]").fill("اللعب بالمكعبات");
  await shot(page, "2.3-parent-form");
  await saveButton(page).click();
  await saved(page);
  await page.reload();
  await last(page).getByText("الفرص 10 · باستقلالية 3 · بعد تلميح 5 · لم تُستخدم المهارة 2").waitFor();
  for (const [chip, text] of [["لم تتح فرصة", "لم تتح فرصة. "], ["تعذّرت الملاحظة", "تعذّرت الملاحظة. "]]) {
    await form(page).getByRole("button", { name: chip }).click();
    assert.equal(await form(page).getByRole("button", { name: "استخدمها بنفسه", exact: true }).count(), 0);
    await form(page).locator("[name=context]").fill("اللعب");
    await saveButton(page).click();
    await saved(page);
    await page.reload();
    await last(page).getByText(text).waitFor();
  }
  await noOverflow(page, "parent 360");
}

try {
  const [skill] = await rows("student_skills", "id, student_id");
  const untouched = ["daily_logs", "reports", "home_activities"], count = () => Promise.all(untouched.map(async x => (await rows(x, "id")).length));
  const before = await count(); // قد تحتوي القاعدة بيانات مدارس أخرى
  await Promise.all([teacherFlow(skill.student_id), parentFlow()]);

  const all = await rows("skill_observations");
  assert.equal(all.length, 4);
  assert.deepEqual(all.filter(r => r.status !== "observed").map(r => [r.environment, r.opportunities, r.independent, r.prompted]),
    [["home", 0, 0, 0], ["home", 0, 0, 0]]);
  assert.deepEqual(await count(), before);

  // العزل عبر PostgREST الحقيقي
  const own = all.find(r => r.environment === "school");
  for (const email of ["agent.teacher2@washijah-users.example", "family2@agent-demo.example"]) {
    const c = await userClient(email);
    for (const t of ["student_skills", "skill_observations"]) assert.deepEqual((await c.from(t).select("*")).data, [], email + t);
    const { data: { user } } = await c.auth.getUser();
    const { id, created_at, simulated, ...row } = own;
    void id; void created_at; void simulated;
    const write = await c.from("skill_observations").insert({ ...row, request_id: crypto.randomUUID(), observer_id: user.id });
    assert.equal(write.error?.code, "42501");
  }
  const teacher = await userClient("agent.teacher@washijah-users.example");
  assert.equal((await teacher.from("skill_observations").select("id")).data.length, 1);
  assert.equal((await teacher.from("skill_observations").update({ note: "x" }).eq("id", own.id)).error?.code, "42501");
  // تكرار الطلب نفسه
  const { id, created_at, simulated, ...again } = own;
  void id; void created_at; void simulated;
  assert.equal((await teacher.from("skill_observations").insert(again)).error?.code, "23505");
  assert.deepEqual(errors, []);
  console.log("2.3 acceptance passed: two accounts, persistence, retry, isolation, no reports");
} finally {
  await close();
}
