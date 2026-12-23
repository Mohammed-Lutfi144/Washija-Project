// اختيار المهارة في المتصفح بمقاس الهاتف، على نسخة محلية بوضع العرض:
// node --env-file=.env.local --import tsx scripts/test-skill-picker.mjs <ar|en> [مجلد لقطات]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { dict } from "../lib/i18n/index.ts";
import { CATALOG } from "../lib/skills/catalog.ts";
import { BASE, close, db, enterDemo, errors, noOverflow, rows } from "./skill-ui-lib.mjs";

const lang = process.argv[2] ?? "ar", shots = process.argv[3], t = dict(lang), c = t.choose;
execFileSync(process.execPath, ["--conditions=react-server", "--import", "tsx", "scripts/skill-demo.ts", "--baseline"], { stdio: ["ignore", "ignore", "inherit"] });
const phone = { width: 390, height: 844 };
const shot = async (page, name) => { await noOverflow(page, name); if (shots) await page.screenshot({ path: `${shots}/picker-${lang}-${name}.png`, fullPage: true }); };
try {
  const student = (await rows("students", "id, full_name")).find(s => s.full_name === "نوّاف").id;
  const skills = async () => (await rows("student_skills")).filter(s => s.student_id === student).sort((a, b) => a.created_at.localeCompare(b.created_at));
  await db.from("student_skills").update({ is_active: false }).eq("student_id", student); // طالب بلا مهارة
  const [T, P] = await Promise.all([enterDemo("teacher", t, phone), enterDemo("parent", t, phone)]);
  await Promise.all([T.enter(), P.enter()]);
  // Next يُبقي الصفحة السابقة مخفية في DOM، فنبحث في الظاهر فقط
  const seen = text => T.page.getByText(text, { exact: true }).filter({ visible: true }).first();
  const field = name => T.page.locator(`[name=${name}]`).filter({ visible: true });
  const page = T.page, save = page.getByRole("button", { name: c.save, exact: true });
  await page.getByRole("link", { name: c.assign }).click();
  await page.waitForURL("**/skill");
  assert(await save.isDisabled());
  const turn = CATALOG.find(s => s.key === "turn");
  await page.getByRole("radio", { name: turn.name[lang] }).check();
  await page.getByRole("button", { name: "90%", exact: true }).click();
  await page.getByRole("button", { name: c.schoolHints[0], exact: true }).click();
  await field("homePlace").fill(c.homeHints[0]);
  await shot(page, "catalog");
  await save.click();
  await page.waitForURL(u => !u.pathname.endsWith("/skill"));
  await seen(turn.name[lang]).waitFor();
  await page.getByText(c.goalIs(90)).filter({ visible: true }).first().waitFor();
  let active = (await skills()).at(-1);
  assert.deepEqual([active.skill_key, active.goal_percent, active.school_place, active.is_active], ["turn", 90, c.schoolHints[0], true]);

  // مخصصة: تحذير الاستبدال، ثم الحفظ
  await page.getByRole("link", { name: c.link }).click();
  await page.getByRole("radio", { name: c.custom }).check();
  await seen(c.replaces).waitFor();
  await field("skill-name").fill("غسل اليدين");
  assert(await save.isDisabled());
  await field("skill-definition").fill("بعد الأكل، يغسل يديه كاملًا دون تذكير.");
  await shot(page, "custom");
  await save.click();
  await page.waitForURL(u => !u.pathname.endsWith("/skill"));
  await seen("غسل اليدين").waitFor();
  active = (await skills()).at(-1);
  assert(/^custom_[a-f0-9]{8}$/.test(active.skill_key));

  // تعديل الهدف وحده لا يبدأ قياسًا جديدًا
  await page.getByRole("link", { name: c.link }).click();
  await page.getByRole("button", { name: "70%", exact: true }).click();
  assert.equal(await page.getByText(c.replaces).filter({ visible: true }).count(), 0);
  await save.click();
  await page.getByText(c.goalIs(70)).filter({ visible: true }).first().waitFor();
  const all = await skills();
  assert.equal(all.length, 3);
  assert.deepEqual([all.at(-1).id, all.at(-1).goal_percent, all.filter(s => s.is_active).length], [active.id, 70, 1]);

  // الأسرة لا تصل إلى صفحة المعلمة
  await P.page.goto(`${BASE}/teacher/agent/${student}/skill`);
  assert(new URL(P.page.url()).pathname.startsWith("/parent"));
  assert.deepEqual(errors, []);
  console.log("Skill picker passed: " + lang);
} finally { await close(); }
