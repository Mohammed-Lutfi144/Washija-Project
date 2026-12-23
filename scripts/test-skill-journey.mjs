// رحلة 3–6 كاملة في المتصفح على نسخة محلية بوضع العرض (SKILL_DEMO_MODE=true):
// node --env-file=.env.local scripts/test-skill-journey.mjs <tv_on|quiet> <improved|dropped|rejected> [--live] [مجلد اللقطات]
// تعيد كل رحلة تهيئة بيانات العرض المحلية أولًا. دون --live يجب تشغيل الخادم بلا مفتاح Gemini، فيُختبر الانقطاع والمحاكاة المعلّمة.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { BASE, close, errors, login, noOverflow, rows, userClient } from "./skill-ui-lib.mjs";

const [answer, scenario, ...rest] = process.argv.slice(2);
const live = rest.includes("--live");
const shots = rest.find(x => !x.startsWith("--"));
const t0 = Date.now();
const log = m => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${m}`);
execFileSync(process.execPath, ["--conditions=react-server", "--import", "tsx", "scripts/skill-demo.ts", "--baseline"], { stdio: "ignore" });
log("seeded");

const button = (page, name) => page.getByRole("button", { name, exact: true });
const shot = (page, name) => shots && page.screenshot({ path: `${shots}/${answer}-${name}.png`, fullPage: true });
const plan = async () => (await rows("intervention_plans"))[0];

try {
  const [skill] = await rows("student_skills", "id, student_id");
  const [teacher, firstParent] = await Promise.all([login("teacher"), login("parent", { width: 360, height: 780 })]);
  let parent = firstParent;
  const studentUrl = `${BASE}/teacher/students/${skill.student_id}`;
  await teacher.goto(studentUrl);
  const agent = teacher.getByTestId("teacher-agent"), family = () => parent.getByTestId("family-agent");
  const gap = page => page.getByTestId("gap-card");

  // التسجيل يكمل 9/10 و3/10
  const form = page => page.getByTestId("observation-form");
  for (const [k, v] of [["opportunities", 2], ["independent", 2], ["prompted", 0]]) await form(teacher).locator(`[name=${k}]`).fill(String(v));
  await form(teacher).locator("[name=context]").fill("اللعب بالمكعبات");
  await button(parent, "طلبها بنفسه").click();
  await button(parent, "طلبها بعد تذكير").click();
  await form(parent).locator("[name=context]").fill("اللعب بالمكعبات");
  await Promise.all([teacher, parent].map(async p => { await button(p, "حفظ الملاحظة").click(); await p.getByTestId("save-result").getByText("تم حفظ").waitFor(); }));
  await Promise.all([teacher.reload(), parent.reload()]);
  for (const p of [teacher, parent]) {
    await gap(p).getByText("9 من 10").waitFor();
    await gap(p).getByText("3 من 10").waitFor();
    await gap(p).getByText("الفارق 60 نقطة لصالح المدرسة").waitFor();
  }
  await shot(teacher, "1-gap");
  log("gap 60");

  const step = async (label, next) => {
    await button(teacher, label).click();
    if (!live) {
      await teacher.getByTestId("agent-error").getByText("خدمة الوكيل غير متاحة").waitFor();
      await gap(teacher).getByText("9 من 10").waitFor(); // القياس مستمر أثناء الانقطاع
      await button(teacher, "تابع بمحاكاة معلّمة").click();
    }
    const problem = teacher.getByTestId("agent-error");
    await next.or(problem).first().waitFor({ timeout: 200_000 });
    assert.equal(await problem.count(), 0, "agent unavailable");
  };
  await step("حلّل الفارق", agent.getByText("بانتظار الأسرة"));
  assert.equal(await agent.getByText(live ? "Gemini" : "محاكاة · دون نموذج", { exact: true }).count(), 1);
  assert.equal((await rows("agent_runs")).length, 1);
  await parent.reload();
  await family().getByText("سؤال واحد لكم").waitFor();
  await shot(parent, "2-question");
  await family().getByRole("button", { name: answer === "tv_on" ? "يوجد صوت تلفاز أو أجهزة" : "المكان هادئ" }).click();
  await family().getByText("إجابتكم").waitFor();
  log("answered");

  await teacher.reload();
  await step("أعدّ مسودة التجربة", button(teacher, "اعتماد وإرسال للأسرة"));
  const change = await teacher.getByTestId("plan-change").textContent();
  if (answer === "quiet") assert(!change.includes("صوت")); else if (!live) assert(change.includes("خفض صوت"));
  log("draft: " + change);
  await shot(teacher, "3-draft");

  if (scenario === "rejected") {
    await button(teacher, "رفض الخطة").click();
    await button(teacher, "حلّل الفارق").waitFor();
    await step("حلّل الفارق", button(teacher, "اعتماد وإرسال للأسرة"));
    const second = await teacher.getByTestId("plan-change").textContent();
    assert.notEqual(second, change);
    const runs = await rows("agent_runs");
    assert.equal(runs.length, 2);
    assert(runs.every(r => r.status === "drafted" && r.answer === answer)); // لم يتكرر السؤال
    assert(runs.some(r => r.previous_plan_id));
    assert.deepEqual(errors, []);
    log(`Journey passed: rejected "${change}" then drafted "${second}"`);
    await close();
    process.exit(0);
  }

  // المسودة غير متاحة للأسرة، لا في الصفحة ولا عبر الواجهة البرمجية
  await parent.reload();
  await gap(parent).waitFor();
  assert.equal(await parent.getByTestId("plan-change").count(), 0);
  const api = await userClient("parent1@demo.washeeja");
  assert.deepEqual((await api.from("intervention_plans").select("*")).data, []);
  assert.deepEqual((await api.from("agent_runs").select("*")).data, []);

  await button(teacher, "اعتماد وإرسال للأسرة").click();
  await agent.getByText("بانتظار موافقة الأسرة").waitFor();
  assert.equal(await button(teacher, "ابدأ التجربة").count(), 0);

  // إغلاق جلسة الأسرة ثم العودة: الخطة بانتظارها
  await parent.context().close();
  parent = await login("parent", { width: 360, height: 780 });
  await family().getByText("بانتظار موافقتكم").waitFor();
  await noOverflow(parent, "family plan 360");
  await shot(parent, "4-family-plan");

  // طلب تعديل يوقف التفعيل، والتعديل يعيد دورة الاعتماد
  await button(parent, "نطلب تعديلًا").click();
  await parent.locator("[name=decision-note]").fill("نفضّل وقت العصر");
  await button(parent, "إرسال الطلب").click();
  await family().getByText("أرسلنا طلب التعديل").waitFor();
  await teacher.reload();
  await agent.getByText("نفضّل وقت العصر").waitFor();
  assert.equal(await button(teacher, "ابدأ التجربة").count(), 0);
  await button(teacher, "تعديل").click();
  await teacher.locator("[name=action]").fill("جرّبوا التغيير أثناء اللعب وقت العصر، وقدّموا المساعدة كالمعتاد.");
  await button(teacher, "حفظ التعديل").click();
  await button(teacher, "اعتماد وإرسال للأسرة").click();
  await agent.getByText("بانتظار موافقة الأسرة").waitFor();
  await parent.reload();
  await family().getByText("وقت العصر").waitFor();
  await button(parent, "نوافق على التجربة").click();
  await family().getByText("بانتظار بدء المعلم").waitFor();
  assert.equal((await plan()).status, "family_accepted");
  await teacher.reload();
  await button(teacher, "ابدأ التجربة").click();
  await agent.getByText("تجربة نشطة").waitFor();
  assert.equal(await button(teacher, "اعرض نتيجة التجربة").count(), 0); // قبل موعد المراجعة
  log("active");

  await button(teacher, scenario === "improved" ? "محاكاة ارتفاع البيت" : "محاكاة انخفاض المدرسة").click();
  await gap(teacher).getByText("الفارق 20 نقطة").waitFor();
  await gap(teacher).getByText("محاكاة · بيانات اصطناعية").waitFor();
  await button(teacher, "اعرض نتيجة التجربة").click();
  const outcome = teacher.getByTestId("outcome-card");
  await outcome.getByText(scenario === "improved" ? "التثبيت والمتابعة" : "تحتاج مراجعة", { exact: true }).waitFor();
  await outcome.getByText(scenario === "improved" ? "7 من 10" : "5 من 10").waitFor();
  if (scenario === "dropped") await outcome.getByText("راجعوا ما تغيّر في الصف").waitFor();
  await teacher.getByTestId("last-observation").getByText("محاكاة").waitFor({ state: "detached" });
  await noOverflow(teacher, "outcome 1280");
  await shot(teacher, "5-outcome");
  await teacher.setViewportSize({ width: 360, height: 780 });
  await noOverflow(teacher, "teacher 360");
  await shot(teacher, "6-teacher-phone");
  await parent.reload();
  await parent.getByTestId("outcome-card").waitFor();
  await noOverflow(parent, "outcome 360");

  const saved = await plan();
  assert.equal(saved.status, "completed");
  assert.equal(saved.outcome.verdict, scenario === "improved" ? "sustain" : "review");
  assert.equal((await rows("reports", "id")).length, 0);
  assert.deepEqual(errors, []);
  log(`Journey passed: ${answer}/${scenario} ${live ? "LIVE" : "MOCK"}`);
} finally {
  await close();
}
