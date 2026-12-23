// لقطات وتسجيلات حزمة التسليم. يعمل من واجهة الموقع وحدها: لا مفاتيح ولا اتصال مباشر بقاعدة البيانات.
// node --import tsx scripts/submission-kit/capture.mjs <shots|video|timeline|scheduled|audit> --lang=en|ar --view=phone|desktop --out=<مجلد> [--base=<رابط>]
// يبدأ دائمًا بزر «ابدأ العرض من جديد»، فلا يمس إلا مدرسة العرض الخيالية.
// التسجيل بلقطات CDP لا recordVideo: الأخير يسجل بحجم CSS (390×844) فيظهر النص ضبابيًا.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { dict } from "../../lib/i18n/index.ts";

const { chromium } = createRequire(new URL("../demo-video/package.json", import.meta.url))("playwright-core");
const mode = process.argv[2], opt = (k, d) => process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const lang = opt("lang", "en"), view = opt("view", "phone"), out = opt("out"), BASE = opt("base", "https://washijah.vercel.app");
assert(["shots", "video", "timeline", "scheduled", "audit"].includes(mode) && out, "usage: see the top of the file");
const t = dict(lang), child = lang === "en" ? "Sami" : "سامي", filmed = ["video", "timeline", "scheduled"].includes(mode);
const VIEWS = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true },
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
  film: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 }, // 1920×1080
  close: { viewport: { width: 960, height: 540 }, deviceScaleFactor: 2 }, // 1920×1080، عمود واحد ونص كبير
};
const main = mode === "timeline" || mode === "scheduled" ? "close" : filmed && view === "desktop" ? "film" : view;
const started = Date.now(), log = m => console.log(`${((Date.now() - started) / 1000).toFixed(1)}s ${m}`);
const sleep = ms => new Promise(r => setTimeout(r, ms));
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--hide-scrollbars"] });
const errors = [], problems = [];
async function open(size) {
  const context = await browser.newContext({ ...VIEWS[size], locale: lang });
  await context.addCookies([{ name: "wsh-lang", value: lang, url: BASE }]);
  // دائرة خفيفة مكان الضغط، في التسجيلات فقط
  if (filmed) await context.addInitScript(() => addEventListener("pointerdown", e => {
    const d = document.createElement("div");
    d.style.cssText = `position:fixed;z-index:99999;pointer-events:none;left:${e.clientX - 22}px;top:${e.clientY - 22}px;width:44px;height:44px;border-radius:50%;background:rgba(46,35,48,.28);border:2px solid #fff;transition:opacity .5s .25s`;
    document.documentElement.append(d); requestAnimationFrame(() => { d.style.opacity = "0"; }); setTimeout(() => d.remove(), 900);
  }, true));
  if (filmed) await context.addInitScript(() => addEventListener("focusin", e => { e.target.spellcheck = false; })); // بلا خط أحمر تحت الكتابة
  const page = await context.newPage();
  page.setDefaultTimeout(40_000);
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(BASE + "/demo");
  await page.getByRole("heading", { name: t.demo.title }).waitFor();
  return page;
}
const enter = async (page, role) => { await tap(page, page.getByRole("button", { name: t.demo[role], exact: true })); await page.waitForURL(role === "teacher" ? "**/teacher/agent" : "**/parent/skill"); await page.getByRole("heading", { name: role === "teacher" ? t.teacher.title : t.family.title }).waitFor(); };
const button = (scope, name) => scope.getByRole("button", { name, exact: true });

// ---- التسجيل ----
const frames = [], marks = [], dir = filmed ? mkdtempSync(join(tmpdir(), "washijah-kit-")) : null;
let filming = null;
async function film(page) {
  if (!filmed || filming?.page === page) return;
  if (filming) { await sleep(900); await filming.cdp.send("Page.stopScreencast"); }
  await page.bringToFront();
  const cdp = await page.context().newCDPSession(page);
  cdp.on("Page.screencastFrame", ({ data, sessionId }) => {
    const file = join(dir, `${String(frames.length).padStart(6, "0")}.jpg`);
    frames.push({ file, at: Date.now() });
    writeFileSync(file, Buffer.from(data, "base64"));
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  const v = VIEWS[main];
  filming = { page, cdp };
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: v.viewport.width * v.deviceScaleFactor, maxHeight: v.viewport.height * v.deviceScaleFactor });
  await sleep(300);
}
const mark = (id, text) => { log(id); if (filmed) marks.push({ id, text, at: Date.now() }); };
const hold = ms => filmed ? sleep(ms) : null;
/** تمرير ناعم بسرعة ثابتة تقريبًا. */
async function glide(page, locator, block = "center") {
  await locator.waitFor();
  if (!filmed) return;
  await locator.evaluate((e, block) => new Promise(done => {
    const r = e.getBoundingClientRect(), room = innerHeight - 76;
    const want = scrollY + (block === "start" || r.height > room ? r.top - 84 : r.top - 38 - (innerHeight - r.height) / 2);
    const to = Math.max(0, Math.min(want, document.documentElement.scrollHeight - innerHeight)), from = scrollY, ms = Math.min(1600, 500 + Math.abs(to - from) * 0.9), t0 = performance.now();
    if (Math.abs(to - from) < 8) return done();
    const go = now => { const p = Math.min(1, (now - t0) / ms), k = p < .5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2; scrollTo({ top: from + (to - from) * k, behavior: "instant" }); if (p < 1) requestAnimationFrame(go); else done(); };
    requestAnimationFrame(go);
  }), block);
}
async function tap(page, locator, after = 1700) {
  if (filmed && filming?.page === page) { await glide(page, locator); await sleep(700); }
  await locator.click();
  if (filmed && filming?.page === page) await sleep(after);
}
async function type(page, locator, text) {
  if (filming?.page !== page) return locator.fill(text);
  await glide(page, locator); await locator.click(); await sleep(350);
  await locator.pressSequentially(text, { delay: 95 }); await sleep(450);
}

// ---- اللقطات والتدقيق ----
const seq = {};
async function settle(page) {
  await page.evaluate(() => Promise.all(document.getAnimations().filter(a => a.animationName === "step-in").map(a => a.finished.catch(() => {}))));
  await page.evaluate(() => document.activeElement?.blur?.());
}
async function check(page, name) {
  const found = await page.evaluate(lang => {
    const bad = [], AR = { test: s => /[ء-ي]/.test(s) && !/^(العربية|التبديل إلى العربية)$|· (Washijah|Home|Loading)|Washijah home/.test(s.trim()) }, // زر اللغة، والوصف ثنائي اللغة مقصودان
      shown = e => e.checkVisibility({ visibilityProperty: true });
    if (document.documentElement.scrollWidth > document.documentElement.clientWidth) bad.push("page overflows sideways");
    if (lang === "en") {
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) { const e = w.currentNode.parentElement; if (AR.test(w.currentNode.data) && shown(e) && !e.closest("script,style")) bad.push("Arabic text: " + w.currentNode.data.trim().slice(0, 60)); }
      for (const e of document.querySelectorAll("[aria-label],[placeholder],[title],[alt]")) if (shown(e)) for (const a of ["aria-label", "placeholder", "title", "alt"]) if (AR.test(e.getAttribute(a) ?? "")) bad.push(`Arabic ${a}: ${e.getAttribute(a).slice(0, 60)}`);
      if (AR.test(document.title)) bad.push("Arabic in title: " + document.title);
      if (document.documentElement.dir !== "ltr") bad.push("dir is not ltr");
    }
    for (const e of document.querySelectorAll("main *")) {
      if (!shown(e) || !e.childNodes.length) continue;
      const s = getComputedStyle(e), text = [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim());
      if (text && (s.overflowX !== "visible" || s.textOverflow === "ellipsis") && e.scrollWidth > e.clientWidth + 1) bad.push("cut text: " + e.textContent.slice(0, 50));
    }
    const boxes = [...document.querySelectorAll("main button,main a,main input,main textarea,main select")].filter(shown).map(e => ({ e, r: e.getBoundingClientRect() }));
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach(b => { if (!a.e.contains(b.e) && !b.e.contains(a.e) && Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 2 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 2) bad.push(`overlap: ${a.e.textContent.slice(0, 25)} / ${b.e.textContent.slice(0, 25)}`); }));
    return [...new Set(bad)];
  }, lang);
  for (const f of found) problems.push(`${name}: ${f}`);
}
/** focus: العنصر الذي يبدأ عنده الإطار. card: صورة إضافية للبطاقة وحدها كاملة. */
async function shot(page, folder, name, { focus, card, quick } = {}) {
  if (filmed) return;
  const n = seq[folder] = (seq[folder] ?? 0) + 1, id = `${String(n).padStart(2, "0")}-${name}`;
  if (!quick) await check(page, `${folder}/${id}`);
  if (focus) await focus.evaluate(e => scrollTo({ top: e.getBoundingClientRect().top + scrollY - 84, behavior: "instant" })); else await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await page.mouse.move(0, 0);
  // أثناء التشغيل: نُظهر الخطوات التي وصلت كاملة بدل التقاطها وهي تتلاشى
  if (quick) await page.evaluate(() => document.getAnimations().filter(a => a.animationName === "step-in").forEach(a => a.finish()));
  else { await sleep(350); await settle(page); }
  mkdirSync(join(out, folder), { recursive: true });
  await page.screenshot({ path: join(out, folder, id + ".png") });
  if (card) { mkdirSync(join(out, `${lang}-cards`), { recursive: true }); await card.screenshot({ path: join(out, `${lang}-cards`, name + ".png"), style: "header,nav{visibility:hidden!important}" }); }
}
const P1 = `${lang}-phone`, D1 = `${lang}-desktop`;
async function finishFilm() {
  await sleep(700);
  await filming.cdp.send("Page.stopScreencast");
  const end = Date.now(), t0 = frames[0].at;
  const name = mode === "video" ? `${lang}-${view}-journey` : mode === "timeline" ? `${lang}-agent-timeline` : `${lang}-scheduled-check`;
  const v = VIEWS[main], w = v.viewport.width * v.deviceScaleFactor, h = v.viewport.height * v.deviceScaleFactor;
  // 30 إطارًا ثابتة: لكل لحظة آخر لقطة ظهرت قبلها، فيطابق الملف الزمن الحقيقي والتوقيتات
  const encode = async (file, args) => {
    const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", "30", "-c:v", "mjpeg", "-i", "-", "-vf", `scale=${w}:${h},format=yuv420p`, "-an", ...args, join(out, file)], { stdio: ["pipe", "ignore", "inherit"] });
    const closed = once(ff, "close");
    for (let k = 0, i = 0, at = -1, data; t0 + (k * 1000) / 30 < end; k++) {
      while (i + 1 < frames.length && frames[i + 1].at <= t0 + (k * 1000) / 30) i++;
      if (i !== at) data = readFileSync(frames[at = i].file);
      if (!ff.stdin.write(data)) await once(ff.stdin, "drain");
    }
    ff.stdin.end();
    assert.equal((await closed)[0], 0, "ffmpeg " + file);
  };
  await Promise.all([
    encode(name + ".mp4", ["-c:v", "libx264", "-preset", "medium", "-crf", "18", "-r", "30", "-movflags", "+faststart"]),
    encode(name + ".webm", ["-c:v", "libvpx-vp9", "-crf", "26", "-b:v", "0", "-row-mt", "1", "-deadline", "realtime", "-cpu-used", "6"]),
  ]);
  const s = ms => +((ms - t0) / 1000).toFixed(1);
  writeFileSync(join(out, name + ".json"), JSON.stringify({ file: name, size: `${w}x${h}`, duration: s(end), steps: marks.map((m, i) => ({ from: Math.max(0, s(m.at)), to: s(marks[i + 1]?.at ?? end), id: m.id, text: m.text })) }, null, 1));
  log(`recorded ${name} ${s(end)}s, ${frames.length} frames`);
}

let stage = "start", done = false;
process.on("exit", c => { if (!done) console.log(`Did not finish: ${stage}, exit ${c}`); });
try {
  const first = await open("phone");
  stage = "restart";
  for (let i = 0; ; i++) {
    const bar = first.getByTestId("restart-demo");
    await button(bar, t.demo.restart).click();
    const ok = bar.getByTestId("demo-restarted"), wait = bar.getByTestId("restart-error");
    await ok.or(wait).first().waitFor();
    if (await ok.count()) break;
    assert(i < 14, await wait.innerText());
    await sleep(5_000);
  }
  await first.context().close();
  log("demo restarted");

  stage = "open";
  const [T, F, D] = await Promise.all([open(main), open(filmed && view === "desktop" && mode === "video" ? "film" : "phone"), filmed ? null : open("desktop")]);
  await shot(T, P1, "demo-entry");
  if (D) await shot(D, D1, "demo-entry");
  await Promise.all([enter(F, "parent"), D && enter(D, "teacher")]);
  const agent = T.getByTestId("teacher-agent"), runCard = T.getByTestId("agent-run"), latest = runCard.getByTestId("run-timeline").first(), family = F.getByTestId("family-agent");
  const board = page => page.getByRole("region", { name: t.teacher.students });
  const openChild = async (page, after) => { await tap(page, board(page).getByRole("link", { name: child }), after); await page.waitForURL("**/teacher/agent/*-*"); await page.getByTestId("gap-card").waitFor(); };

  stage = "sign-in";
  if (mode === "video") {
    await film(T);
    mark("demo-entry", "The public demo page. The label says the data is fictional.");
    await sleep(3000);
    mark("teacher-sign-in", "Tap \"Enter as teacher\". The teacher's page opens.");
  }
  await enter(T, "teacher");
  await hold(1500);
  await shot(T, P1, "teacher-home");
  await openChild(T);
  if (D) await openChild(D);
  const childUrl = T.url();

  stage = "record";
  if (!filmed) {
    await T.goto(childUrl + "/skill"); await T.getByRole("heading", { name: t.choose.title }).waitFor();
    await shot(T, P1, "choose-skill");
    await shot(T, P1, "goal-and-places", { focus: T.locator("fieldset").nth(1) });
    await D.goto(childUrl + "/skill"); await D.getByRole("heading", { name: t.choose.title }).waitFor();
    await shot(D, D1, "choose-skill");
    await Promise.all([T.goto(childUrl), D.goto(childUrl)]);
    await T.getByTestId("gap-card").waitFor(); await D.getByTestId("gap-card").waitFor();
  }
  const form = T.getByTestId("observation-form");
  if (mode === "video") {
    mark("skill", "Sami's page: this week's use at school and at home, then the target skill and the goal.");
    await hold(1500);
    await glide(T, T.getByRole("link", { name: t.choose.link })); await sleep(2200);
    mark("observation", "The teacher records today's play: 2 opportunities, 2 independent, 0 prompted.");
  }
  for (const [k, v] of [["opportunities", "2"], ["independent", "2"], ["prompted", "0"]]) await type(T, form.locator(`[name=${k}]`), v);
  await type(T, form.locator("[name=context]"), lang === "en" ? "Playing with blocks" : "اللعب بالمكعبات");
  await shot(T, P1, "record-observation", { focus: form });
  const save = button(form, t.observe.save);
  if (filmed) await glide(T, save);
  if (mode === "timeline") { await save.focus(); await film(T); mark("observation", "Today's observation is filled in and ready to save."); await sleep(1200); }
  if (filmed) await sleep(700);
  mark("agent-thinks-1", "She saves. The agent starts by itself and its steps appear one by one, live.");
  await save.click();
  await T.locator("[data-testid=run-timeline][data-status=running]").first().waitFor();
  const steps = latest.getByTestId("run-step"), waiting = agent.getByText(t.teacher.waiting);
  if (filmed) { while (!(await waiting.count())) { await sleep(120); await follow(); } }
  else {
    for (const [min, name] of [[3, "agent-thinking"]]) {
      while (await steps.count() < min && !(await waiting.count())) await sleep(60);
      if (!(await waiting.count())) await shot(T, P1, name, { focus: runCard, quick: true });
    }
  }
  /** يبقي آخر خطوة ظاهرة أثناء العمل. */
  async function follow() {
    await latest.evaluate(e => { const b = e.getBoundingClientRect().bottom + 28 - innerHeight; if (b > 2) scrollBy({ top: Math.min(b, 26), behavior: "instant" }); });
  }
  const readSteps = async () => { for (let i = 0; i < 70; i++) { await follow(); await sleep(16); } };
  await waiting.waitFor();
  const source = () => latest.getAttribute("data-source");
  const real = async () => { if (opt("need") && await source() !== opt("need")) { done = true; log("RETRY: source is " + await source()); process.exit(3); } }; // مصدر غير المطلوب: نعيد من البداية
  log(`question ready, source ${await source()}`);
  await real();
  await sleep(800);
  if (filmed) await readSteps();
  if (mode === "timeline") {
    mark("decision-1", "The decision: ask the family one question.");
    await sleep(4000);
    mark("review-steps", "Slow scroll back over every step, from reading the numbers to the decision.");
    await glide(T, runCard, "start"); await sleep(3000);
    await finishFilm();
  } else {
    await hold(3500);
    await shot(T, P1, "agent-steps-question", { focus: runCard, card: lang === "en" ? runCard : null });
    const gap = T.getByTestId("gap-card");
    await gap.getByText(t.gap.points(60, "school")).waitFor();
    if (mode === "video") { mark("gap", "The gap in numbers: 9 of 10 at school, 3 of 10 at home."); await glide(T, gap); await sleep(3500); }
    await shot(T, P1, "gap-9-of-10-vs-3-of-10", { card: lang === "en" ? gap : null, focus: gap });
    if (D) { await D.getByText(t.teacher.waiting).waitFor(); await shot(D, D1, "gap-and-question"); }

    stage = "family";
    await family.getByText(t.family.question).waitFor();
    if (mode === "video") { await film(F); mark("family-question", "The family's screen: one question, four one-tap answers."); await glide(F, family); await sleep(3500); }
    await shot(F, P1, "family-question", { focus: family });
    mark("family-answer", "Sami's mother taps \"TV or devices are on\".");
    await tap(F, button(family, t.answers.tv_on), 500);
    await family.getByText(t.family.thanks).waitFor();
    await hold(1200);
    await shot(F, P1, "family-answered");
    if (mode === "video") { await film(T); mark("agent-thinks-2", "Back on the teacher's page. The answer starts the agent again: it searches its knowledge base and drafts one change."); await glide(T, runCard, "start"); }
    const change = agent.getByTestId("plan-change");
    if (D) {
      const live = D.getByTestId("agent-run"), seen = live.getByTestId("run-timeline").first();
      while (!(await change.count()) && !(await seen.getAttribute("data-status") === "running" && await seen.getByTestId("run-step").count() >= 4)) await sleep(50);
      if (!(await change.count())) await Promise.all([shot(D, D1, "agent-thinking", { focus: live, quick: true }), shot(T, P1, "agent-thinking-after-answer", { focus: runCard, quick: true })]);
      else if (mode === "shots") { done = true; log("RETRY: the live view after the answer was missed"); process.exit(3); }
    }
    if (filmed) while (!(await change.count())) { await sleep(120); await follow(); }
    await change.waitFor();
    log(`draft ready, source ${await source()}, change ${await change.innerText()}`);
    await real();
    await sleep(900);
    if (filmed) await readSteps();
    await hold(3000);
    await shot(T, P1, "agent-steps-suggestion", { focus: runCard, card: lang === "en" ? runCard : null });
    if (mode === "video") { mark("suggestion", "The suggestion follows from the family's answer, with the numbers behind it."); await glide(T, agent, "start"); await sleep(4500); }
    await shot(T, P1, "suggestion-after-answer", { focus: agent });
    if (D) { await D.getByTestId("teacher-agent").getByTestId("plan-change").waitFor(); await shot(D, D1, "suggestion"); }

    // الحالات الفرعية التي لا تظهر في القصة: فحص النص والتداخل فقط
    if (mode === "audit") for (const [page, size] of [[T, "phone"], [D, "desktop"]]) {
      const panel = page.getByTestId("teacher-agent"), f = page.getByTestId("observation-form");
      await button(panel, t.plan.edit).click(); await check(page, size + " edit plan"); await button(panel, t.cancel).click();
      await button(panel, t.plan.reject).click(); await check(page, size + " reject plan"); await button(panel, t.cancel).click();
      await page.getByText(t.run.history, { exact: false }).click(); await check(page, size + " earlier runs");
      for (const [k, v] of [["opportunities", "3"], ["independent", "1"], ["prompted", "1"]]) await f.locator(`[name=${k}]`).fill(v);
      await check(page, size + " prompted observation");
      await button(f, t.observe.statuses.unobserved).click(); await check(page, size + " could not observe");
      await page.reload(); await panel.getByTestId("plan-change").waitFor();
    }
    if (mode === "audit") for (const size of [VIEWS.phone.viewport, VIEWS.desktop.viewport]) {
      await F.setViewportSize(size);
      const f = F.getByTestId("observation-form");
      for (const a of ["independent", "prompted", "none"]) await f.getByRole("button", { name: t.observe.attempts[a], exact: true }).first().click();
      await check(F, `family observation ${size.width}`);
      await F.setViewportSize(VIEWS.phone.viewport);
    }

    stage = "approvals";
    const inbox = T.getByTestId("approvals");
    if (mode === "video") mark("approval-inbox", "The approval inbox. The teacher reads the plan and approves it.");
    await tap(T, T.getByRole("link", { name: t.teacher.title }));
    await inbox.getByTestId("plan-change").waitFor();
    if (mode === "video") { await glide(T, inbox, "start"); await sleep(2500); }
    await shot(T, P1, "approval-inbox", { focus: inbox });
    if (D) { await D.getByRole("link", { name: t.teacher.title }).click(); await D.getByTestId("approvals").getByTestId("plan-change").waitFor(); await shot(D, D1, "approval-inbox-and-today"); }
    await tap(T, button(inbox, t.plan.approve));
    await inbox.getByText(t.teacher.noApprovals).waitFor();
    await family.getByText(t.family.statuses.teacher_approved).waitFor();
    if (mode === "video") { await film(F); mark("family-approves", "The plan reaches the family only now. They agree."); await glide(F, family); await sleep(3500); }
    await shot(F, P1, "family-reviews-plan", { focus: family });
    await tap(F, button(family, t.family.accept));
    await family.getByText(t.family.statuses.family_accepted).waitFor();
    await hold(1200);
    await shot(F, P1, "family-agreed");

    stage = "trial";
    if (mode === "video") { await film(T); mark("start-trial", "Both sides have approved, so the teacher can start the trial."); await sleep(800); }
    await openChild(T, 1200);
    await tap(T, button(agent, t.plan.start));
    await agent.getByText(t.status.active, { exact: true }).waitFor();
    await hold(1200);
    await shot(T, P1, "trial-running", { focus: agent });
    if (mode === "video") mark("time-ahead", "Demo tool: move one week ahead with simulated numbers. The page says a review is due.");
    await tap(T, button(agent, t.teacher.improved));
    const due = agent.getByText(t.teacher.dueNote(t.teacher.due.review_due));
    await due.waitFor();
    if (mode === "video") { await glide(T, agent, "start"); await sleep(2500); }
    const scan = button(agent, t.teacher.scan);
    if (mode === "scheduled") { await agent.evaluate(e => scrollTo({ top: e.getBoundingClientRect().top + scrollY - 84, behavior: "instant" })); await film(T); mark("review-due", "A blue note says the review date has been reached. Nobody has asked for a review."); await sleep(3000); }
    await shot(T, P1, "scheduled-check-due", { focus: agent });
    if (D) { await openChild(D); await D.getByTestId("teacher-agent").getByText(t.teacher.dueNote(t.teacher.due.review_due)).waitFor(); }

    stage = "scheduled";
    mark("run-check", "Tap \"Run the scheduled check\". It is the same check that is set to run once a day by itself.");
    await tap(T, scan, 300);
    await agent.getByTestId("scan-result").waitFor();
    const outcome = T.getByTestId("outcome-card");
    await outcome.getByText(t.gap.of(7, 10)).waitFor();
    if (filmed) { await glide(T, agent.getByTestId("scan-result")); mark("check-result", "The page reports how many skills were checked and that the agent ran for one."); await sleep(2800); }
    await shot(T, P1, "scheduled-check-done", { focus: agent });
    if (filmed) { mark("check-steps", "The agent's own steps, labelled \"Scheduled check · Review date reached\"."); await glide(T, runCard, "start"); await sleep(4500); }
    await shot(T, P1, "scheduled-check-steps", { focus: runCard, card: lang === "en" ? runCard : null });
    if (filmed) { mark("result", "Before and after, each place separately: home 30% to 70%, school steady at 90%."); await glide(T, outcome, "start"); await sleep(6000); }
    await shot(T, P1, "result-before-after", { focus: outcome, card: lang === "en" ? outcome : null });
    if (D) { await D.getByTestId("outcome-card").getByText(t.gap.of(7, 10)).waitFor(); await shot(D, D1, "result-before-after"); }
    if (mode === "video") mark("today", "\"What the agent did today\": every run, with its trigger and its decision.");
    if (mode !== "scheduled") {
      await tap(T, T.getByRole("link", { name: t.teacher.title }));
      const today = T.getByTestId("today-runs");
      await today.getByText(t.run.triggers.scheduled, { exact: false }).first().waitFor();
      if (mode === "video") { await sleep(1200); await glide(T, today); await sleep(3000); }
      await shot(T, P1, "today-summary");
      await shot(T, P1, "today-runs", { focus: today });
      if (D) { await D.getByRole("link", { name: t.teacher.title }).click(); await D.getByTestId("today-runs").getByText(t.run.triggers.scheduled, { exact: false }).first().waitFor(); await shot(D, D1, "what-the-agent-did-today"); }
      await F.getByTestId("outcome-card").waitFor();
      if (mode === "video") { await film(F); mark("family-result", "The family sees the same result on their own page."); await glide(F, F.getByTestId("outcome-card"), "start"); await sleep(4000); }
      await shot(F, P1, "family-result", { focus: F.getByTestId("outcome-card") });
    }
    if (filmed) await finishFilm();
  }
  assert.deepEqual(errors, []);
  if (!filmed) console.log(`${Object.entries(seq).map(e => e.join(" ")).join(", ")}\nproblems ${problems.length}\n${[...new Set(problems)].join("\n")}`);
  done = true;
  log("done");
} catch (e) {
  for (const [i, p] of browser.contexts().flatMap(c => c.pages()).entries()) await p.screenshot({ path: join(out, `fail-${i}.png`) }).catch(() => {});
  console.error(stage, String(e.stack).slice(0, 700));
  process.exitCode = 1;
} finally {
  await Promise.race([browser.close(), sleep(5000)]);
  if (dir) rmSync(dir, { recursive: true, force: true });
  process.exit();
}
