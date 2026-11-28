// تصوير لقطات فيديو عرض «وَشيجة» الخام.
//   node --env-file=../../.env.local record.mjs 01        مشهد واحد (01..07)
//   node --env-file=../../.env.local record.mjs stills    اللقطات الثابتة
//   node --env-file=../../.env.local record.mjs manifest  يجمع manifest.json
// كل مشهد يكتب raw/NN-*.mp4 و raw/NN-*.json (توقيت الأحداث ومستطيلاتها بإحداثيات المخرج) و proxy/NN-*.mp4.
// الحالة بين المشاهد (معرّف الطالب، رابط الدعوة، الجلسات) في video/.tmp/ فقط، وتُمسح عند التنظيف.
import fs from "node:fs";
import path from "node:path";
import { readState, writeState, TMP, cleanup, snapshot } from "./db.mjs";
import {
  BASE, DESKTOP, DESKTOP_STILL, PHONE, RAW, STILLS, VIDEO, Scene, newContext, waitReady, closeBrowser, sleep, extractCheckFrames,
} from "./lib.mjs";

const STUDENT = {
  name: "فهد",
  birth: "2019-04-12",
  need: "تأخر نطق",
  guardian: "أم فهد",
  relation: "أم",
};
const LOG = {
  learned: "نطق أسماء خمس فواكه من الصور: تفاحة، موزة، برتقالة، عنب، فراولة.",
  behavior: "كان هادئًا في الحصة الأولى، واحتاج تذكيرًا مرتين للبقاء في مقعده بعد الاستراحة",
  strengths: "نطق كلمة «موزة» كاملة دون مساعدة، وأشار إلى الصورة بثقة.",
  note: "نرجو تشجيعه على طلب الأشياء بالكلمة بدل الإشارة.",
  title: "رأسي وكتفاي — أنشودة وحركة",
  goal: "تقليد الحركات وتسمية أجزاء الجسم",
  steps: "شغّلوا الأنشودة واجلسوا أمامه\nقلّدوا الحركات معًا ببطء\nاطلبوا منه تسمية جزء واحد بعد كل مقطع",
  duration: "10",
  youtube: "https://www.youtube.com/watch?v=WX8HmogNyCY", // Super Simple Songs — Head Shoulders Knees & Toes
};
const PARENT = {
  reason: "ضيق الوقت",
  note: "طبّقنا نصف النشاط قبل النوم، وأحبّ الأنشودة كثيرًا.",
  question: "كيف أطبّق نشاط اليوم مع طفلي؟",
};

const stateFile = (n) => path.join(TMP, n);
const need = (k) => {
  const v = readState()[k];
  if (!v) throw new Error(`state.${k} missing — run the earlier scene first`);
  return v;
};

async function recordScene(meta, device, prepare, body) {
  console.log(`\n▶ ${meta.name}`);
  const ctx = await newContext(device, { storageState: meta.storageState });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.warn("  ! pageerror:", e.message.slice(0, 120)));
  try {
    await prepare(page);
    const s = new Scene(page, { ...meta, device });
    await s.start();
    await body(s, page, ctx);
    const m = await s.stop();
    const frames = await extractCheckFrames(m);
    console.log("  check frames:\n   " + frames.join("\n   "));
    return { m, ctx, page };
  } catch (e) {
    await page.screenshot({ path: path.join(VIDEO, "check", `${meta.name}-ERROR.png`) }).catch(() => {});
    await ctx.close();
    throw e;
  }
}

const scenes = {
  // ---------------------------------------------------------------- 01
  async "01"() {
    if (!readState().startedAt) writeState({ startedAt: new Date().toISOString(), studentName: STUDENT.name });
    const { ctx } = await recordScene(
      { id: "01", name: "01-login-desktop", title: "تسجيل دخول مديرة المدرسة" },
      DESKTOP,
      async (page) => {
        await page.goto(BASE + "/login");
        await waitReady(page);
      },
      async (s, page) => {
        await s.hold(800, "صفحة الدخول");
        await s.type(page.locator("#username"), "demo.admin", "اسم المستخدم demo.admin");
        await s.type(page.locator("#password"), process.env.DEMO_PASSWORD, "كلمة المرور (محجوبة)", { secret: true });
        await s.click(page.getByRole("button", { name: "دخول", exact: true }), "زر «دخول»", { pauseAfter: 0 });
        await page.waitForURL((u) => u.pathname.startsWith("/school"), { timeout: 30000 });
        await waitReady(page);
        s.log("navigate", "لوحة المدرسة /school", null, { url: "/school" });
        await s.hold(2200, "لوحة المدرسة بعد الدخول");
      },
    );
    await ctx.storageState({ path: stateFile("admin.json") });
    await ctx.close();
  },

  // ---------------------------------------------------------------- 02
  async "02"() {
    const { ctx } = await recordScene(
      { id: "02", name: "02-school-dashboard", title: "لوحة مدير المدرسة", storageState: stateFile("admin.json") },
      DESKTOP,
      async (page) => {
        await page.goto(BASE + "/school");
        await waitReady(page);
      },
      async (s, page) => {
        await s.hold(1000, "لوحة المدرسة");
        const tiles = page.locator("main .grid").first().locator(":scope > *");
        const n = Math.min(await tiles.count(), 4);
        for (let i = 0; i < n; i++) {
          await s.hover(tiles.nth(i), `بطاقة إحصاء ${i + 1}`);
          await sleep(700);
        }
        await s.scrollTo(page.getByRole("heading", { name: "يحتاجون انتباهًا" }), "تمرير إلى «يحتاجون انتباهًا»", { at: 0.12 });
        await s.hover(page.getByRole("heading", { name: "يحتاجون انتباهًا" }).locator("xpath=following-sibling::*[1]"), "قائمة «يحتاجون انتباهًا»");
        await sleep(1500);
        const c1 = page.getByText("معدل التوثيق أسبوعيًا").first();
        await s.scrollTo(c1, "تمرير إلى الرسمين", { at: 0.1 });
        await s.hover(c1, "رسم معدل التوثيق أسبوعيًا");
        await sleep(800);
        const bars = page.locator(".recharts-bar-rectangle");
        if (await bars.count()) await s.hover(bars.nth(Math.floor((await bars.count()) / 2)), "عمود في رسم التوثيق");
        await sleep(1200);
        await s.hover(page.getByText("استجابات الأهل للأنشطة").first(), "رسم استجابات الأهل للأنشطة");
        await sleep(1500);
        const all = page.getByRole("link", { name: /عرض كل المعلمين/ });
        await s.scrollTo(page.getByRole("heading", { name: "المعلمون" }), "تمرير إلى قائمة المعلمين", { at: 0.2 });
        await sleep(900);
        await s.click(all, "«عرض كل المعلمين»", { pauseAfter: 0 });
        await page.waitForURL((u) => u.pathname === "/school/teachers", { timeout: 30000 });
        await waitReady(page);
        s.log("navigate", "صفحة المعلمين /school/teachers", null, { url: "/school/teachers" });
        await s.hold(1500, "جدول المعلمين");
        await s.type(page.getByLabel("بحث في المعلمين"), "نورة", "البحث عن «نورة»", { pauseAfter: 0 });
        await s.hold(2000, "نتيجة البحث");
      },
    );
    await ctx.close();
  },

  // ---------------------------------------------------------------- 03
  async "03"() {
    const { ctx, page: p } = await recordScene(
      { id: "03", name: "03-teacher-add-student", title: "المعلمة تضيف طالبًا وتدعو ولي الأمر" },
      DESKTOP,
      async (page) => {
        await page.goto(BASE + "/login");
        await waitReady(page);
      },
      async (s, page) => {
        await s.hold(600, "صفحة الدخول");
        await s.type(page.locator("#username"), "demo.teacher", "اسم المستخدم demo.teacher");
        await s.type(page.locator("#password"), process.env.DEMO_PASSWORD, "كلمة المرور (محجوبة)", { secret: true });
        await s.click(page.getByRole("button", { name: "دخول", exact: true }), "زر «دخول»", { pauseAfter: 0 });
        await page.waitForURL((u) => u.pathname === "/teacher", { timeout: 30000 });
        await waitReady(page);
        s.log("navigate", "لوحة المعلمة /teacher", null, { url: "/teacher" });
        await s.hold(1800, "لوحة المعلمة");
        await s.click(page.getByRole("link", { name: "إضافة طالب" }).first(), "«إضافة طالب»", { pauseAfter: 0 });
        await page.waitForURL((u) => u.pathname === "/teacher/students/new", { timeout: 30000 });
        await waitReady(page);
        s.log("navigate", "نموذج إضافة طالب", null, { url: "/teacher/students/new" });
        await s.hold(1200, "النموذج المبسّط");
        await s.type(page.locator("#full_name"), STUDENT.name, "اسم الطالب «فهد»");
        await s.fillDate(page.locator("#birth_date"), STUDENT.birth, "تاريخ الميلاد");
        await s.select(page.locator("#need_type"), STUDENT.need, `نوع الاحتياج: ${STUDENT.need}`);
        await s.type(page.locator("#guardian_name"), STUDENT.guardian, "اسم ولي الأمر «أم فهد»");
        await s.click(page.getByRole("radio", { name: STUDENT.relation, exact: true }), "صلة القرابة: أم");
        await s.hold(800, "النموذج مكتمل");
        await s.click(page.getByRole("button", { name: "حفظ الطالب ودعوة ولي الأمر" }), "«حفظ الطالب ودعوة ولي الأمر»", { pauseAfter: 0 });
        await page.getByRole("heading", { name: "دعوة ولي الأمر" }).waitFor({ timeout: 30000 });
        await waitReady(page);
        // الرابط يُقرأ من الصفحة ويُحفظ في .tmp فقط (يظهر محجوبًا في الفيديو)
        const url = (await page.locator("[data-invite-url]").textContent()).trim();
        fs.mkdirSync(TMP, { recursive: true });
        fs.writeFileSync(stateFile("invite.txt"), url);
        const href = await page.getByRole("link", { name: "الانتقال إلى صفحة الطالب" }).getAttribute("href");
        writeState({ studentId: href.split("/").pop() });
        s.log("wait", "شاشة «دعوة ولي الأمر»");
        await s.scrollBy(140, { desc: "تمرير خفيف لإظهار البطاقة كاملة" });
        await s.hold(1500, "شاشة الدعوة");
        await s.hover(page.getByRole("note"), "تنبيه: الرابط يظهر مرة واحدة");
        await sleep(1200);
        await s.click(page.locator("[data-invite-wa]"), "«شارك عبر واتساب»", { pauseAfter: 0 });
        await page.locator("#__demo_toast").waitFor({ timeout: 5000 });
        s.log("wait", "إشعار: فُتح واتساب برسالة الدعوة (اعتراض دون مغادرة)");
        await s.hold(3000, "إشعار واتساب");
      },
    );
    await ctx.storageState({ path: stateFile("teacher.json") });
    if (!/\/i\//.test(fs.readFileSync(stateFile("invite.txt"), "utf8"))) throw new Error("invite link not captured");
    console.log("  invite link saved to video/.tmp/invite.txt; studentId", readState().studentId);
    await p.close();
    await ctx.close();
  },

  // ---------------------------------------------------------------- 04
  async "04"() {
    const sid = need("studentId");
    const { ctx } = await recordScene(
      { id: "04", name: "04-teacher-daily-log", title: "توثيق اليوم وإرسال التقرير للأهل", storageState: stateFile("teacher.json") },
      DESKTOP,
      async (page) => {
        await page.goto(`${BASE}/teacher/students/${sid}`);
        await waitReady(page);
      },
      async (s, page) => {
        await s.hold(1000, "صفحة فهد");
        await s.click(page.locator(`a[href="/teacher/log/${sid}"]`).first(), "«وثّق اليوم»", { pauseAfter: 0 });
        await page.waitForURL((u) => u.pathname === `/teacher/log/${sid}`, { timeout: 30000 });
        await waitReady(page);
        s.log("navigate", "صفحة التوثيق اليومي", null, { url: "/teacher/log/<id>" });
        await s.hold(1200, "نموذج التوثيق");
        await s.type(page.getByLabel("ماذا تعلّم اليوم"), LOG.learned, "ماذا تعلّم اليوم");
        await s.type(page.getByLabel("وصف السلوك"), LOG.behavior, "كيف كان سلوكه", { pauseAfter: 400 });
        await s.click(page.getByRole("button", { name: "+ تجاوب مع التعليمات" }), "اقتراح سريع «تجاوب مع التعليمات»");
        await s.click(page.getByRole("radio", { name: "جيد", exact: true }), "تقييم السلوك: جيد 🙂");
        await s.type(page.getByLabel("التميز اليوم"), LOG.strengths, "بماذا تميّز اليوم");
        await s.type(page.getByLabel("ملاحظة للأهل"), LOG.note, "ملاحظة للأهل");
        await s.type(page.locator("#activity_title"), LOG.title, "عنوان النشاط المنزلي");
        await s.type(page.locator("#activity_goal"), LOG.goal, "الهدف من النشاط");
        await s.type(page.locator("#activity_instructions"), LOG.steps, "طريقة التنفيذ (خطوات)");
        await s.type(page.locator("#activity_duration"), LOG.duration, "المدة 10 دقائق", { pauseAfter: 400 });
        await s.type(page.locator("#youtube_url"), LOG.youtube, "رابط فيديو يوتيوب", { pauseAfter: 300 });
        const prev = page.getByRole("button", { name: "تشغيل المعاينة" });
        await prev.waitFor({ timeout: 10000 });
        await page.waitForFunction(() => [...document.images].every((i) => i.complete), null, { timeout: 10000 }).catch(() => {});
        await s.scrollTo(prev, "ظهور معاينة الفيديو", { at: 0.18 });
        await s.hover(prev, "معاينة فيديو يوتيوب");
        await s.hold(2000, "معاينة الفيديو");
        const send = page.getByRole("button", { name: "أرسل للأهل" });
        await s.click(send, "«أرسل للأهل»", { pauseAfter: 0 });
        s.log("wait", "جارٍ كتابة التقرير بالذكاء الاصطناعي (زمن حقيقي)");
        const t = Date.now();
        await page.waitForURL((u) => u.pathname.startsWith("/teacher/reports/"), { timeout: 150000 });
        await waitReady(page);
        writeState({ logId: new URL(page.url()).pathname.split("/").pop() });
        s.log("navigate", `معاينة التقرير (بعد ${((Date.now() - t) / 1000).toFixed(1)} ث)`, null, { url: "/teacher/reports/<logId>" });
        const ai = page.getByText("صاغه الذكاء من كتابتك");
        const fb = page.getByText("تقرير احتياطي من كتابتك");
        if (await fb.count()) {
          writeState({ reportSource: "fallback" });
          throw new Error("REPORT_FALLBACK");
        }
        writeState({ reportSource: "ai" });
        await s.hold(1500, "تأكيد الإرسال");
        await s.hover(ai, "شارة «صاغه الذكاء من كتابتك»");
        await s.hold(1800, "شارة الذكاء الاصطناعي");
        const h = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
        const steps = Math.max(1, Math.ceil(h / 380));
        for (let i = 0; i < steps; i++) {
          await s.scrollBy(380, { desc: "تمرير في معاينة التقرير", duration: 1600 });
          await sleep(1300);
        }
        await s.hold(1200, "نهاية التقرير");
      },
    );
    await ctx.close();
  },

  // ---------------------------------------------------------------- 05
  async "05"() {
    const invite = fs.readFileSync(stateFile("invite.txt"), "utf8").trim();
    const { ctx } = await recordScene(
      { id: "05", name: "05-parent-phone", title: "ولي الأمر على الجوال: الدعوة والتقرير والاستجابة والمساعد" },
      PHONE,
      async (page) => {
        await page.goto(invite); // GET لا يستهلك الرمز
        await waitReady(page);
      },
      async (s, page) => {
        await s.hold(1500, "صفحة الترحيب بولي الأمر");
        await s.click(page.getByRole("button", { name: "ادخل إلى وَشيجة" }), "«ادخل إلى وَشيجة»", { pauseAfter: 0 });
        await page.waitForURL((u) => u.pathname === "/parent", { timeout: 45000 });
        await waitReady(page);
        s.log("navigate", "صفحة اليوم /parent", null, { url: "/parent" });
        await s.hold(2000, "بطاقة الترحيب");
        await s.scrollTo(page.getByRole("heading", { name: /^يوم / }).first(), "تمرير إلى بطاقة «يوم فهد»", { at: 0.08 });
        await s.hold(2200, "بطاقة اليوم");
        await s.scrollBy(500, { desc: "قراءة بطاقة اليوم" });
        await s.hold(1500, "بطاقة اليوم");
        const play = page.getByRole("button", { name: "تشغيل المعاينة" });
        await s.scrollTo(page.getByText(LOG.title).first(), "تمرير إلى بطاقة النشاط المنزلي", { at: 0.08 });
        await s.hold(1800, "بطاقة النشاط");
        await s.scrollTo(play, "تمرير إلى الفيديو المضمّن", { at: 0.3 });
        await s.click(play, "تشغيل الفيديو المضمّن", { pauseAfter: 0 });
        const frame = page.frameLocator('iframe[src*="youtube"]');
        await frame.locator("video").waitFor({ state: "attached", timeout: 20000 }).catch(() => console.warn("  ! no <video> in iframe"));
        // انتظار بدء التشغيل الفعلي ثم ثانيتان
        for (let i = 0; i < 40; i++) {
          const t = await frame.locator("video").evaluate((v) => v.currentTime).catch(() => 0);
          if (t > 0.2) break;
          await sleep(250);
        }
        s.log("wait", "الفيديو يعمل (ثانيتان)");
        await sleep(2200);
        await frame.locator("video").evaluate((v) => v.pause()).catch(() => {});
        await s.scrollTo(page.getByRole("heading", { name: "كيف كان النشاط؟" }), "تمرير إلى «كيف كان النشاط؟»", { at: 0.1 });
        await s.hold(1200, "بطاقة الاستجابة");
        await s.click(page.getByRole("radio", { name: /جزئي/ }), "«جزئيًا»");
        await s.click(page.getByRole("button", { name: PARENT.reason, exact: true }), `السبب: ${PARENT.reason}`);
        await s.type(page.locator("#note"), PARENT.note, "ملاحظة للمعلم");
        await s.click(page.getByRole("button", { name: "أرسل للمعلم" }), "«أرسل للمعلم»", { pauseAfter: 0 });
        await page.getByRole("status").filter({ hasText: /./ }).first().waitFor({ timeout: 20000 });
        await waitReady(page);
        s.log("wait", "رسالة تشجيعية بعد الإرسال");
        await s.ensureInView(page.getByRole("heading", { name: "كيف كان النشاط؟" }));
        await s.hold(2500, "تأكيد الاستجابة");
        await s.click(page.getByRole("link", { name: "المساعد", exact: true }), "شريط التنقل: «المساعد»", { pauseAfter: 0 });
        await page.waitForURL((u) => u.pathname === "/parent/assistant", { timeout: 30000 });
        await waitReady(page);
        s.log("navigate", "المساعد الذكي", null, { url: "/parent/assistant" });
        await s.hold(2000, "المساعد والأسئلة المقترحة");
        const box = page.locator("textarea").last();
        await s.type(box, PARENT.question, "سؤال: كيف أطبّق نشاط اليوم مع طفلي؟", { pauseAfter: 500 });
        const BUBBLE = "li:has(> div.rounded-2xl)";
        const before = await page.locator(BUBBLE).count();
        await s.click(page.getByRole("button", { name: "إرسال", exact: true }), "إرسال السؤال", { pauseAfter: 0 });
        s.log("wait", "المساعد يكتب الرد (زمن حقيقي)");
        const t = Date.now();
        // انتهاء البث: ظهور المصادر أو خطأ، ثم ثبات النص
        await page.waitForFunction(
          (before) => {
            const err = [...document.querySelectorAll('[role="alert"]')].some((e) => /تعذّر/.test(e.textContent));
            const items = [...document.querySelectorAll("li")].filter((l) => l.querySelector(":scope > div.rounded-2xl"));
            const last = items[items.length - 1];
            const streaming = !!document.querySelector("li .animate-pulse");
            return err || (items.length > before && !streaming && last && last.textContent.length > 40);
          },
          before,
          { timeout: 120000, polling: 250 },
        );
        const failed = await page.locator('[role="alert"]').filter({ hasText: "تعذّر" }).count();
        const fallback = await page.locator('[aria-label="رد احتياطي"]').count();
        if (failed || fallback) {
          writeState({ assistantFailed: true });
          throw new Error("ASSISTANT_FAILED");
        }
        s.log("wait", `اكتمل الرد (${((Date.now() - t) / 1000).toFixed(1)} ث)`);
        await sleep(800);
        const reply = page.locator(BUBBLE).last();
        await s.scrollTo(reply, "تمرير إلى بداية الرد", { at: 0.12 });
        await s.hold(1800, "قراءة الرد");
        const sum = reply.locator("summary");
        const rb = await reply.boundingBox();
        if (rb && rb.height > 600) {
          const steps = Math.ceil((rb.height - 500) / 300);
          for (let i = 0; i < steps; i++) {
            await s.scrollBy(300, { desc: "قراءة الرد", duration: 1500 });
            await sleep(1100);
          }
        }
        if (await sum.count()) {
          await s.scrollTo(sum, "سطر المصادر", { at: 0.45 });
          await s.hold(1200, "سطر «استند إلى»");
          await s.click(sum, "فتح المصادر");
          await s.ensureInView(reply.locator("details ul"));
          await s.hold(2200, "قائمة المصادر");
        } else console.warn("  ! no sources line in reply");
      },
    );
    await ctx.storageState({ path: stateFile("parent.json") });
    await ctx.close();
  },

  // ---------------------------------------------------------------- 05b
  // لقطة بديلة لتشغيل الفيديو: في المشهد 05 ظهر خطأ يوتيوب 153 لأن الدخول من /i/ تنقّل داخلي
  // يُبقي سياسة no-referrer للمستند، فلا يصل Referer ليوتيوب. هنا تحميل جديد لـ/parent فيعمل التشغيل.
  async "05b"() {
    const { ctx } = await recordScene(
      { id: "05b", name: "05b-parent-video-insert", title: "إدراج: تشغيل فيديو النشاط عند ولي الأمر (بديل المقطع 20–33ث من المشهد 05)", storageState: stateFile("parent.json") },
      PHONE,
      async (page) => {
        await page.goto(BASE + "/parent");
        await waitReady(page);
        const bb = await page.getByText(LOG.title).first().boundingBox();
        await page.evaluate((y) => scrollTo(0, y), bb.y - 844 * 0.08);
        await sleep(500);
      },
      async (s, page) => {
        await s.hold(1200, "بطاقة النشاط المنزلي");
        const play = page.getByRole("button", { name: "تشغيل المعاينة" });
        await s.scrollTo(play, "تمرير إلى الفيديو المضمّن", { at: 0.3 });
        await s.click(play, "تشغيل الفيديو المضمّن", { pauseAfter: 0 });
        const frame = page.frameLocator('iframe[src*="youtube"]');
        let t = 0;
        for (let i = 0; i < 60 && t < 0.2; i++) {
          t = await frame.locator("video").evaluate((v) => v.currentTime).catch(() => 0);
          await sleep(250);
        }
        if (t < 0.2) throw new Error("VIDEO_NOT_PLAYING");
        s.log("wait", "الفيديو يعمل");
        await sleep(3000);
        await frame.locator("video").evaluate((v) => v.pause()).catch(() => {});
        s.log("wait", "إيقاف مؤقت");
      },
    );
    await ctx.close();
  },

  // ---------------------------------------------------------------- 06
  async "06"() {
    const sid = need("studentId");
    const { ctx } = await recordScene(
      { id: "06", name: "06-teacher-sees-response", title: "المعلمة ترى استجابة ولي الأمر وتعتمد نمطًا", storageState: stateFile("teacher.json") },
      DESKTOP,
      async (page) => {
        await page.goto(BASE + "/teacher");
        await waitReady(page);
      },
      async (s, page) => {
        await s.hold(1200, "لوحة المعلمة");
        const card = page.locator(`a[href="/teacher/students/${sid}"]`).first();
        await s.ensureInView(card);
        await s.hover(card.locator("xpath=ancestor::*[contains(@class,'rounded-2xl')][1]"), "بطاقة فهد: قرأ الأهل + جزئيًا");
        await s.hold(1800, "حالة فهد في اللوحة");
        await s.click(card, "فتح ملف فهد", { pauseAfter: 0 });
        await page.waitForURL((u) => u.pathname === `/teacher/students/${sid}`, { timeout: 30000 });
        await waitReady(page);
        s.log("navigate", "ملف فهد", null, { url: "/teacher/students/<id>" });
        await s.hold(1500, "ملف فهد");
        await s.hover(page.getByText("حالة ولي الأمر").first(), "بطاقة «حالة ولي الأمر»: دخل اليوم");
        await s.hold(1800, "حالة ولي الأمر");
        const latest = page.getByRole("heading", { name: "آخر التوثيقات" });
        await s.scrollTo(latest, "تمرير إلى آخر التوثيقات", { at: 0.15 });
        const entry = latest.locator("xpath=following::*[contains(@class,'rounded-2xl')][1]");
        await s.hover(entry, "سجل اليوم: قرأه الأهل + استجابة «جزئيًا» وسببها وملاحظتها");
        await s.hold(3000, "استجابة ولي الأمر");
        await s.scrollBy(-99999, { desc: "العودة لأعلى", duration: 1500 });
        await s.click(page.getByRole("link", { name: "طلابي" }).first(), "العودة إلى «طلابي»", { pauseAfter: 0 });
        await page.waitForURL((u) => u.pathname === "/teacher", { timeout: 30000 });
        await waitReady(page);
        await s.hold(900, "لوحة المعلمة");
        await s.click(page.locator('a[href="/teacher/patterns"]').first(), "«أنماط بانتظار اعتمادك»", { pauseAfter: 0 });
        await page.waitForURL((u) => u.pathname === "/teacher/patterns", { timeout: 30000 });
        await waitReady(page);
        s.log("navigate", "الأنماط المعلّقة", null, { url: "/teacher/patterns" });
        await s.hold(1800, "نمط سامي المعلّق");
        await s.hover(page.getByText("الأدلة من السجل").first(), "الأدلة بالتواريخ");
        await s.hold(2200, "الأدلة");
        const approve = page.getByRole("button", { name: "اعتماد", exact: true }).first();
        await s.click(approve, "«اعتماد» نمط سامي", { pauseAfter: 0 });
        await page.waitForFunction(() => !document.querySelector("main button") || !/^\s*اعتماد\s*$/.test([...document.querySelectorAll("main button")].map((b) => b.textContent).join("|")), null, { timeout: 20000 }).catch(() => {});
        await waitReady(page);
        s.log("wait", "اعتُمد النمط");
        await s.hold(2500, "بعد الاعتماد");
      },
    );
    await ctx.close();
  },

  // ---------------------------------------------------------------- 07 (b-roll)
  async "07"() {
    const sami = await samiId();
    const broll = [
      { key: "a", name: "07a-broll-home", title: "الصفحة الرئيسية", device: DESKTOP, url: "/", dy: 900 },
      { key: "b", name: "07b-broll-teacher", title: "لوحة المعلمة وبطاقات الطلاب", device: DESKTOP, url: "/teacher", state: "teacher.json", dy: 400 },
      { key: "c", name: "07c-broll-student-charts", title: "ملف سامي مع الرسوم", device: DESKTOP, url: `/teacher/students/${sami}`, state: "teacher.json", dy: 1300, from: "درجة السلوك عبر الزمن" },
      { key: "d", name: "07d-broll-parent-progress", title: "تطور الطفل (ولي الأمر)", device: PHONE, url: "/parent/progress", state: "demo-parent.json", dy: 1200 },
      { key: "e", name: "07e-broll-assistant-history", title: "سجل المساعد (ولي الأمر)", device: PHONE, url: "/parent/assistant", state: "demo-parent.json", dy: -1400, bottom: true },
    ];
    if (!fs.existsSync(stateFile("demo-parent.json"))) await demoParentState();
    for (const b of broll) {
      const { ctx } = await recordScene(
        { id: `07${b.key}`, name: b.name, title: b.title, storageState: b.state ? stateFile(b.state) : undefined },
        b.device,
        async (page) => {
          await page.goto(BASE + b.url);
          await waitReady(page);
          await page.evaluate(() => {
            window.__demoHide?.();
            sessionStorage.setItem("__demo_cursor", "[2,2]"); // الفأرة خارج المحتوى: لا تلميحات ولا تمييز أزرار
          });
          if (b.from) {
            const el = page.getByText(b.from).first();
            const bb = await el.boundingBox();
            await page.evaluate((y) => scrollTo(0, y), bb.y - 120);
          }
          if (b.bottom) await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
          await sleep(600);
        },
        async (s) => {
          await s.scrollBy(b.dy, { desc: "تمرير هادئ", duration: 6000 });
        },
      );
      await ctx.close();
    }
  },

  // ---------------------------------------------------------------- stills
  async stills() {
    const sid = need("studentId");
    const logId = need("logId");
    const sami = await samiId();
    if (!fs.existsSync(stateFile("demo-parent.json"))) await demoParentState();
    const shots = [
      { file: "desktop-01-home", dev: DESKTOP_STILL, url: "/" },
      { file: "desktop-02-login", dev: DESKTOP_STILL, url: "/login" },
      { file: "desktop-03-school-dashboard", dev: DESKTOP_STILL, url: "/school", state: "admin.json", full: true },
      { file: "desktop-04-teacher-dashboard", dev: DESKTOP_STILL, url: "/teacher", state: "teacher.json" },
      { file: "desktop-05-log-form", dev: DESKTOP_STILL, url: `/teacher/log/${sid}`, state: "teacher.json", full: true },
      { file: "desktop-06-report-preview", dev: DESKTOP_STILL, url: `/teacher/reports/${logId}`, state: "teacher.json", full: true },
      { file: "desktop-07-student-charts", dev: DESKTOP_STILL, url: `/teacher/students/${sami}`, state: "teacher.json", scrollTo: "درجة السلوك عبر الزمن" },
      { file: "desktop-08-patterns", dev: DESKTOP_STILL, url: "/teacher/patterns", state: "teacher.json" },
      { file: "desktop-09-student-profile", dev: DESKTOP_STILL, url: `/teacher/students/${sami}`, state: "teacher.json" },
      { file: "phone-01-home", dev: PHONE, url: "/" },
      { file: "phone-02-parent-report", dev: PHONE, url: "/parent", state: "parent.json", full: true },
      { file: "phone-03-parent-activity", dev: PHONE, url: "/parent", state: "parent.json", scrollTo: LOG.title },
      { file: "phone-04-assistant", dev: PHONE, url: "/parent/assistant", state: "parent.json", bottom: true, full: true },
      { file: "phone-05-parent-progress", dev: PHONE, url: "/parent/progress", state: "demo-parent.json", full: true },
      { file: "phone-06-log-form", dev: PHONE, url: `/teacher/log/${sid}`, state: "teacher.json" },
    ];
    for (const sh of shots) {
      const ctx = await newContext(sh.dev, { storageState: sh.state ? stateFile(sh.state) : undefined });
      const page = await ctx.newPage();
      await page.goto(BASE + sh.url);
      await waitReady(page);
      await page.evaluate(() => {
        window.__demoHide?.();
      });
      // MarkRead/ping لا تغيّر الشكل؛ ننتظر الرسوم
      await sleep(800);
      if (sh.scrollTo) {
        const bb = await page.getByText(sh.scrollTo).first().boundingBox();
        await page.evaluate((y) => scrollTo(0, y), bb.y - 100);
        await sleep(700);
      }
      if (sh.bottom) {
        await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
        await sleep(700);
      }
      const out = path.join(STILLS, `${sh.file}.png`);
      await page.screenshot({ path: out });
      if (sh.full) {
        await page.evaluate(() => scrollTo(0, 0));
        await page.screenshot({ path: path.join(STILLS, `${sh.file}-full.png`), fullPage: true });
      }
      console.log("  ✓", out);
      await ctx.close();
    }
  },

  async manifest() {
    const scenesMeta = fs
      .readdirSync(RAW)
      .filter((f) => /^\d\d[a-z]?-.*\.json$/.test(f))
      .sort()
      .map((f) => {
        const m = JSON.parse(fs.readFileSync(path.join(RAW, f), "utf8"));
        const { events, ...rest } = m;
        return { ...rest, json: `raw/${f}`, events_count: events.length };
      });
    const stills = fs.readdirSync(STILLS).filter((f) => f.endsWith(".png")).sort().map((f) => `stills/${f}`);
    const manifest = {
      project: "وَشيجة — لقطات فيديو العرض الخام",
      generated_at: new Date().toISOString(),
      base_url: BASE,
      notes: [
        "الإحداثيات في ملفات المشاهد بإحداثيات المخرج (بكسل الفيديو)، t بالثواني من أول إطار.",
        "سطح المكتب: نافذة CSS 1280×720 بكثافة 1.5 ← 1920×1080. الجوال: 390×844 بكثافة 3 ← 1170×2532.",
        "أول ثانية ونصف وآخر ثانية ونصف من كل مشهد ثابتة للانتقالات.",
        "رابط الدعوة محجوب في الفيديو، وزر واتساب معترَض داخل الصفحة.",
      ],
      scenes: scenesMeta,
      stills,
    };
    fs.writeFileSync(path.join(VIDEO, "manifest.json"), JSON.stringify(manifest, null, 2));
    console.log("✓ manifest.json:", scenesMeta.length, "scenes,", stills.length, "stills");
  },

  async cleanup() {
    const done = await cleanup();
    const after = await snapshot();
    console.log(JSON.stringify({ done, after }, null, 2));
  },
};

async function samiId() {
  const st = readState();
  if (st.samiId) return st.samiId;
  const ctx = await newContext(DESKTOP, { storageState: stateFile("teacher.json") });
  const page = await ctx.newPage();
  await page.goto(BASE + "/teacher");
  await waitReady(page);
  const href = await page.locator('a[href^="/teacher/students/"]').filter({ hasText: "سامي" }).first().getAttribute("href");
  await ctx.close();
  writeState({ samiId: href.split("/").pop() });
  return href.split("/").pop();
}

/** ولي أمر العرض (أم سامي) عبر زر «ادخل كولي أمر» في الصفحة الرئيسية — لا استدعاءات ذكاء. */
async function demoParentState() {
  const ctx = await newContext(PHONE);
  const page = await ctx.newPage();
  await page.goto(BASE + "/");
  await waitReady(page);
  await Promise.all([page.waitForURL((u) => u.pathname.startsWith("/parent"), { timeout: 30000 }), page.getByRole("button", { name: "ادخل كولي أمر" }).first().click()]);
  await waitReady(page);
  await ctx.storageState({ path: stateFile("demo-parent.json") });
  await ctx.close();
}

const which = process.argv.slice(2);
if (!which.length) {
  console.log("usage: record.mjs 01|02|...|07|stills|manifest|cleanup");
  process.exit(1);
}
try {
  for (const w of which) {
    if (!scenes[w]) throw new Error(`unknown scene ${w}`);
    await scenes[w]();
  }
} finally {
  await closeBrowser();
}
