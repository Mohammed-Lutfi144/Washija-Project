// رحلة العرض كاملة على نسخة محلية بمقاس الهاتف. الخادم: SKILL_AGENT_MODEL=mock SKILL_AGENT_MOCK_MS=1200
// npm run test:agent:e2e -- <ar|en> <main|reject|concern|silence> [--shots <مجلد>] [--video <ملف.mp4>] [--wide] [--restart]
// --restart: البداية بزر «ابدأ العرض من جديد» في صفحة العرض، لا بالسكربت
// تعيد بيانات العرض المحلية إلى البداية أولًا. لا تعيد تحميل أي صفحة: التحديث المباشر جزء من الاختبار.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { dict } from "../lib/i18n/index.ts";
import { AGENT_DEMO } from "../lib/agent/demo-accounts.ts";
import { close, db, demoStudents, enterDemo, errors, noOverflow, rows, userClient } from "./skill-ui-lib.mjs";

const [lang = "ar", scenario = "main"] = process.argv.slice(2).filter(a => !a.startsWith("--"));
const flag = name => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const shots = flag("--shots"), video = flag("--video"), t = dict(lang);
const phone = { width: 390, height: 844 }, desk = { width: 1280, height: 860 };
const size = process.argv.includes("--wide") ? desk : phone;
const t0 = Date.now(), log = m => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${m}`);
const restart = process.argv.includes("--restart");
// نهاية دون نتيجة تُطبع دائمًا، حتى لو أُغلقت العملية قبل وصول الخطأ
let finished = false, stage = "start";
process.on("exit", code => { if (!finished) console.log(`Journey did not finish: stage ${stage}, exit ${code}`); });
if (!restart) execFileSync(process.execPath, ["--conditions=react-server", "--import", "tsx", "scripts/skill-demo.ts", "--baseline"], { stdio: ["ignore", "ignore", "inherit"] });
if (!restart) log("seeded");

let n = 0;
if (shots) mkdirSync(shots, { recursive: true });
const shot = async (page, name, focus) => {
  await noOverflow(page, name);
  if (!shots) return;
  if (focus) await focus.evaluate(e => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 76));
  else await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
  await page.evaluate(() => Promise.all(document.getAnimations().filter(a => a.animationName === "step-in").map(a => a.finished.catch(() => {}))));
  await page.screenshot({ path: join(shots, `${String(++n).padStart(2, "0")}-${name}.png`) });
};
const button = (scope, name) => scope.getByRole("button", { name, exact: true });

// ---- تصوير اختياري ----
const frames = [], dir = video && mkdtempSync(join(tmpdir(), "skill-demo-"));
let filming = null;
async function film(page) {
  if (!video) return;
  if (filming?.page === page) return;
  if (filming) { await filming.page.waitForTimeout(1200); await filming.cdp.send("Page.stopScreencast"); }
  await page.bringToFront();
  const cdp = await page.context().newCDPSession(page);
  cdp.on("Page.screencastFrame", ({ data, sessionId }) => {
    const file = join(dir, `${String(frames.length).padStart(5, "0")}.jpg`);
    writeFileSync(file, Buffer.from(data, "base64"));
    frames.push({ file, at: Date.now() });
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 90 });
  filming = { page, cdp };
}
const see = async (locator, ms = 2500) => {
  await locator.waitFor();
  if (!video) return;
  await locator.evaluate(e => e.scrollIntoView({ block: "center", behavior: "smooth" }));
  await locator.page().waitForTimeout(ms);
};
const press = async (scope, name) => { await see(button(scope, name), 900); await button(scope, name).click(); };

try {
  if (restart) {
    stage = "restart";
    const { page } = await enterDemo("teacher", t, phone);
    const bar = page.getByTestId("restart-demo");
    for (let i = 0; ; i++) {
      await bar.getByRole("button", { name: t.demo.restart, exact: true }).click();
      const done = bar.getByTestId("demo-restarted"), wait = bar.getByTestId("restart-error");
      await done.or(wait).first().waitFor();
      if (await done.count()) break;
      assert(i < 14, "restart stayed blocked: " + await wait.innerText());
      await page.waitForTimeout(5_000);
    }
    assert.equal(await bar.getByTestId("demo-midway").count(), 0);
    await page.context().close();
    log("restarted with the button");
  }
  const student = (await demoStudents()).find(s => s.full_name === "سامي").id;
  const skill = (await rows("student_skills", "id, student_id")).find(s => s.student_id === student).id;
  const mine = async table => (await rows(table)).filter(r => r.student_skill_id === skill).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const [T, P] = await Promise.all([enterDemo("teacher", t, size), enterDemo("parent", t, phone)]);
  const teacher = T.page, parent = P.page;
  await film(teacher);
  await shot(teacher, "demo-entry");
  stage = "sign-in";
  await Promise.all([T.enter(), P.enter()]);
  stage = "journey";
  log("signed in");
  assert.deepEqual(await teacher.evaluate(() => [document.documentElement.lang, document.documentElement.dir]), lang === "en" ? ["en", "ltr"] : ["ar", "rtl"]);
  await see(teacher.getByRole("heading", { name: t.teacher.title }));
  const child = lang === "en" ? "Sami" : "سامي";
  await teacher.getByRole("region", { name: t.teacher.students }).getByRole("link", { name: child }).click();
  await teacher.waitForURL("**/teacher/agent/*-*");

  // 1. المعلمة تسجل، والوكيل يبدأ وحده
  const form = teacher.getByTestId("observation-form"), agent = teacher.getByTestId("teacher-agent"), latest = teacher.getByTestId("agent-run").getByTestId("run-timeline").first();
  const steps = latest.getByTestId("run-step"), family = parent.getByTestId("family-agent");
  await see(form, 800);
  for (const [k, v] of [["opportunities", 2], ["independent", 2], ["prompted", 0]]) await form.locator(`[name=${k}]`).fill(String(v));
  await form.locator("[name=context]").fill(lang === "en" ? "Playing with blocks" : "اللعب بالمكعبات");
  await shot(teacher, "teacher-records", form);
  await press(teacher, t.observe.save);
  const saved = Date.now();
  await teacher.getByTestId("save-result").getByText(t.messages.saved).waitFor();
  await teacher.locator('[data-testid=run-timeline][data-status=running]').first().waitFor();
  const partial = await steps.count();
  if (video) await see(latest, 500);
  await shot(teacher, "agent-working", teacher.getByTestId("agent-run"));
  await agent.getByText(t.teacher.waiting).waitFor();
  log(`question ready ${Date.now() - saved}ms after save, live view showed ${partial} steps first`);
  assert(partial < await steps.count(), "steps appear during the run");
  await see(latest, 4000);
  await shot(teacher, "agent-asks-family", teacher.getByTestId("agent-run"));
  await see(teacher.getByTestId("gap-card"), 2500);
  await teacher.getByTestId("gap-card").getByText(t.gap.points(60, "school")).waitFor();
  await shot(teacher, "gap", teacher.getByTestId("gap-card"));

  // المصدر من السجل نفسه: gemini أو mock أو fallback، فلا نصف تشغيلًا بغير ما كان
  const sources = async () => (await mine("agent_runs")).map(r => `${r.trigger}=${r.source}`).join(" ");
  if (scenario === "silence") {
    await press(agent, t.teacher.silence);
    await agent.getByText(t.teacher.dueNote(t.teacher.due.no_reply)).waitFor();
    await press(agent, t.teacher.scan);
    await agent.getByTestId("scan-result").getByText(t.teacher.scanned(3, 1)).waitFor();
    await agent.getByTestId("plan-change").waitFor();
    const [last] = (await mine("agent_runs")).slice(-1);
    assert.deepEqual([last.trigger, last.due], ["scheduled", "no_reply"]);
    log("Journey passed: silence handled by the scheduled check (" + await sources() + ")");
    finished = true;
    process.exit(0);
  }

  // 2. الأسرة تجيب من هاتفها دون تحديث يدوي
  await family.getByText(t.family.question).waitFor();
  await film(parent);
  await see(family, 2500);
  if (scenario === "concern") await family.locator("[name=answer-note]").fill("صار يضرب رأسه أثناء اللعب");
  await shot(parent, "family-question", family);
  const answered = Date.now();
  await press(family, scenario === "reject" ? t.answers.quiet : t.answers.tv_on);
  await family.getByText(t.family.thanks).waitFor();
  await see(family, 1500);

  if (scenario === "concern") {
    await agent.getByText(t.teacher.handed.concern).waitFor();
    assert.equal((await mine("intervention_plans")).length, 0);
    const [last] = (await mine("agent_runs")).slice(-1);
    assert(!JSON.stringify(last.steps).includes("رأسه")); // النص لا يدخل السجل
    assert.equal(last.metrics.model_calls, 0);
    await shot(teacher, "concern-handed-to-teacher", agent);
    await press(agent, t.teacher.reviewed);
    await agent.getByTestId("plan-change").waitFor();
    log("concern handed over, then continued after the teacher's review");
  } else {
    await film(teacher);
    await agent.getByTestId("plan-change").waitFor();
    log(`draft ready ${Date.now() - answered}ms after the family's answer`);
    await see(latest, 4500);
    await shot(teacher, "agent-proposes", teacher.getByTestId("agent-run"));
    await see(agent.getByTestId("plan-change"), 4000);
    const first = (await mine("intervention_plans"))[0];
    // النموذج الحقيقي حر في اختيار أي تغيير مسموح. المحاكاة تختار الأول دائمًا
    const real = (await mine("agent_runs")).some(r => r.source === "gemini");
    if (!real) assert.equal(first.change, scenario === "reject" ? "help_card" : "reduce_noise");
    else assert(["help_card", "same_activity", ...(scenario === "reject" ? [] : ["reduce_noise"])].includes(first.change));
    // المسودة غير متاحة للأسرة، لا في الصفحة ولا عبر الواجهة البرمجية
    assert.equal(await parent.getByTestId("plan-change").count(), 0);
    const api = await userClient(AGENT_DEMO.parent);
    for (const table of ["intervention_plans", "agent_runs"]) assert.deepEqual((await api.from(table).select("*")).data, []);

    if (scenario === "reject") {
      await press(agent, t.plan.reject);
      await agent.locator("[name=decision-note]").fill("البطاقة لا تناسبه الآن");
      await press(agent, t.plan.confirmReject);
      await agent.getByText(t.changes[first.change === "help_card" ? "same_activity" : "help_card"]).waitFor();
      const runs = await mine("agent_runs");
      assert.equal(runs.filter(r => r.trigger === "observation").length, 1); // لم يتكرر السؤال
      await press(agent, t.plan.edit);
      await agent.locator("[name=action]").fill("استخدموا المكعبات نفسها وقت العصر في البيت والصف.");
      await press(agent, t.plan.save);
      await agent.getByText("وقت العصر").waitFor();
      await press(agent, t.plan.approve);
      await agent.getByText(t.plan.waitingFamily).waitFor();
      await family.getByText("وقت العصر").waitFor();
      await press(family, t.family.revise);
      await family.locator("[name=decision-note]").fill("نفضّل الصباح");
      await press(family, t.family.send);
      await agent.getByText("نفضّل الصباح").waitFor();
      assert.equal(await button(agent, t.plan.start).count(), 0);
      log("rejection, edit and family revision loop passed");
    } else {
      // 3. الموافقات من صندوق اليوم
      await teacher.getByRole("link", { name: t.teacher.title }).click();
      const inbox = teacher.getByTestId("approvals");
      await inbox.getByTestId("plan-change").waitFor();
      await shot(teacher, "approval-inbox", inbox);
      if (shots) {
        await teacher.setViewportSize(desk);
        await shot(teacher, "today-desktop");
        await teacher.setViewportSize(size);
      }
      await press(inbox, t.plan.approve);
      await inbox.getByText(t.teacher.noApprovals).waitFor();
      await film(parent);
      await family.getByText(t.family.statuses.teacher_approved).waitFor();
      await see(family, 4000);
      await shot(parent, "family-approves", family);
      await press(family, t.family.accept);
      await family.getByText(t.family.statuses.family_accepted).waitFor();
      await film(teacher);
      await teacher.getByRole("region", { name: t.teacher.students }).getByRole("link", { name: child }).click();
      await press(agent, t.plan.start);
      await agent.getByText(t.status.active).waitFor();
      await see(agent.getByText(t.status.active), 1500);
      await shot(teacher, "trial-active", agent);
      // 4. تقديم الزمن، ثم الفحص المجدول يجد المراجعة المستحقة
      await press(agent, t.teacher.improved);
      await agent.getByText(t.teacher.dueNote(t.teacher.due.review_due)).waitFor();
      assert.equal((await mine("agent_runs")).length, 2); // الزمن تقدّم والوكيل لم يعمل بعد
      await see(agent.getByText(t.teacher.scanHint, { exact: false }), 1500);
      await shot(teacher, "scheduled-check-due", agent.getByText(t.teacher.dueNote(t.teacher.due.review_due)));
      await press(agent, t.teacher.scan);
      const outcome = teacher.getByTestId("outcome-card");
      await outcome.getByText(t.gap.of(7, 10)).waitFor();
      await outcome.getByText(t.verdicts.sustain, { exact: true }).waitFor();
      await outcome.getByText(t.simulated).waitFor();
      await see(outcome, 5000);
      await shot(teacher, "result", outcome);
      await shot(teacher, "scheduled-run-steps", teacher.getByTestId("agent-run"));
      await film(parent);
      await parent.getByTestId("outcome-card").waitFor();
      await see(parent.getByTestId("outcome-card"), 3500);
      await shot(parent, "family-result", parent.getByTestId("outcome-card"));
      const plan = (await mine("intervention_plans"))[0];
      assert.equal(plan.status, "completed");
      assert.equal(plan.outcome.verdict, "sustain");
      const runs = await mine("agent_runs");
      assert.deepEqual(runs.map(r => r.trigger), ["observation", "family_answer", "scheduled"]);
      log("run times ms " + JSON.stringify(runs.map(r => r.metrics.total_ms)));
      assert(runs.every(r => !/[ء-ي]/.test(JSON.stringify(r.steps))));
    }
  }
  if (lang === "en") for (const page of [teacher, parent]) {
    // نص عربي متبقٍ في الواجهة الإنجليزية (عدا زر اللغة وما كتبه الناس، وهو dir=auto أو داخل حقل)
    const left = await page.evaluate(() => {
      const out = [], w = document.createTreeWalker(document.querySelector("main"), NodeFilter.SHOW_TEXT);
      while (w.nextNode()) { const e = w.currentNode.parentElement; if (/[ء-ي]/.test(w.currentNode.data) && !e.closest("[dir=auto],button[aria-label],textarea,script")) out.push(w.currentNode.data); }
      return out;
    });
    assert.deepEqual(left.filter(x => !x.includes("نفضّل")), []);
  }
  const { count } = await db.from("reports").select("id", { count: "exact", head: true }).in("student_id", (await demoStudents()).map(s => s.id));
  assert.equal(count, 0); // لم يُرسل أي تقرير
  assert.deepEqual(errors, []);
  if (video) {
    await filming.page.waitForTimeout(800);
    await filming.cdp.send("Page.stopScreencast");
    const path = f => f.replaceAll("\\", "/");
    const list = frames.map((f, i) => `file '${path(f.file)}'\nduration ${Math.min(5, Math.max(0.02, ((frames[i + 1]?.at ?? f.at + 2000) - f.at) / 1000))}`).join("\n");
    writeFileSync(join(dir, "list.txt"), `${list}\nfile '${path(frames.at(-1).file)}'\n`);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(dir, "list.txt"), "-vf", "fps=30,scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2:color=0xfff9fb,format=yuv420p", "-c:v", "libx264", "-crf", "20", video]);
    log("recorded " + video);
  }
  finished = true;
  log(`Journey passed: ${lang}/${scenario} (${await sources()})`);
} finally {
  await close();
  if (dir) rmSync(dir, { recursive: true, force: true });
}
