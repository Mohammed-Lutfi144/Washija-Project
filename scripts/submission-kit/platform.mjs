// لقطات المنصة الأساسية من «مدرسة العرض» القديمة: فتح صفحات فقط، بلا حفظ ولا إرسال ولا سؤال للمساعد.
// node scripts/submission-kit/platform.mjs --out=<مجلد> [--list]
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
const { chromium } = createRequire(new URL("../demo-video/package.json", import.meta.url))("playwright-core");
const opt = (k, d) => process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const BASE = opt("base", "https://washijah.vercel.app"), out = opt("out");
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--hide-scrollbars"] });
async function enter(role, label) {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, locale: "ar" })).newPage();
  await page.goto(BASE + "/login");
  await page.getByRole("button", { name: label }).click();
  await page.waitForURL("**/" + role);
  await page.waitForLoadState("networkidle");
  return page;
}
const links = (page, re) => page.$$eval("a[href]", (a, re) => [...new Set(a.map(x => x.getAttribute("href")))].filter(h => new RegExp(re).test(h)), re);
async function shot(page, name, { path, focus, desktop } = {}) {
  if (desktop) await page.setViewportSize({ width: 1440, height: 900 }); else await page.setViewportSize({ width: 390, height: 844 });
  if (path) await page.goto(BASE + path);
  await page.waitForLoadState("networkidle"); await page.waitForTimeout(700);
  await page.evaluate(() => scrollTo(0, 0));
  if (focus) await page.locator(focus).filter({ visible: true }).first().evaluate(e => scrollTo({ top: e.getBoundingClientRect().top + scrollY - 84, behavior: "instant" }));
  await page.mouse.move(0, 0); await page.waitForTimeout(300);
  await page.screenshot({ path: join(out, name + ".png") });
  console.log(name, new URL(page.url()).pathname.replace(/[0-9a-f-]{36}/g, "<id>"), (await page.locator("main").first().innerText()).replace(/\s+/g, " ").slice(0, 160));
}
try {
  const [T, P] = await Promise.all([enter("teacher", "ادخل كمعلم"), enter("parent", "ادخل كولي أمر")]);
  await shot(P, "01-family-today-report");
  await shot(P, "02-home-activity", { focus: "text=النشاط المنزلي" });
  await shot(P, "03-family-reply", { focus: "text=كيف كان النشاط" });
  await shot(P, "04-assistant", { path: "/parent/assistant" });
  await shot(P, "05-past-reports", { path: "/parent/history" });
  await shot(P, "06-family-progress", { path: "/parent/progress" });
  await shot(T, "07-patterns-for-approval", { path: "/teacher/patterns" });
  await T.goto(BASE + "/teacher"); await T.waitForLoadState("networkidle");
  const [sami] = await T.locator('a[href^="/teacher/students/"]').filter({ hasText: "سامي" }).evaluateAll(a => a.map(x => x.getAttribute("href")));
  await shot(T, "08-student-page-desktop", { path: sami, desktop: true });
  // تقرير صاغه الذكاء الاصطناعي، لا النسخة الاحتياطية
  for (const rep of await links(T, "^/teacher/reports/")) {
    await T.goto(BASE + rep); await T.waitForLoadState("networkidle");
    if (await T.getByText("احتياطي").count()) continue;
    await shot(T, "09-teacher-report"); break;
  }
} finally { await Promise.race([browser.close(), new Promise(r => setTimeout(r, 5000))]); process.exit(); }
