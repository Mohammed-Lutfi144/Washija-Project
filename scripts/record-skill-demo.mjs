// فيديو احتياطي للسيناريو على النسخة المحلية ببيانات اصطناعية (يحتاج ffmpeg، وخادمًا بوضع العرض دون مفتاح Gemini):
// node --env-file=.env.local scripts/record-skill-demo.mjs <out.mp4>
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BASE, close, login, rows } from "./skill-ui-lib.mjs";

const out = process.argv[2];
if (!out) throw new Error("Output path required");
execFileSync(process.execPath, ["--conditions=react-server", "--import", "tsx", "scripts/skill-demo.ts", "--baseline"], { stdio: "ignore" });
const dir = mkdtempSync(join(tmpdir(), "skill-demo-"));
const frames = [];
const size = { width: 1280, height: 720 };
const wait = ms => new Promise(r => setTimeout(r, ms));

async function filmed(page) {
  const cdp = await page.context().newCDPSession(page);
  cdp.on("Page.screencastFrame", ({ data, sessionId }) => {
    const file = join(dir, `${String(frames.length).padStart(5, "0")}.jpg`);
    writeFileSync(file, Buffer.from(data, "base64"));
    frames.push({ file, at: Date.now() });
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  return {
    page,
    on: async () => { await page.bringToFront(); await cdp.send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: size.width, maxHeight: size.height }); },
    off: () => cdp.send("Page.stopScreencast"),
  };
}

try {
  const [skill] = await rows("student_skills", "student_id");
  const teacher = await filmed(await login("teacher", size)), parent = await filmed(await login("parent", size));
  await teacher.page.goto(`${BASE}/teacher/students/${skill.student_id}`);
  for (const p of [teacher.page, parent.page]) await p.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  const b = (p, name) => p.getByRole("button", { name, exact: true });
  const see = async (locator, ms = 2500) => {
    await locator.waitFor();
    await locator.evaluate(e => e.scrollIntoView({ block: "center", behavior: "smooth" }));
    await wait(ms);
  };
  const press = async (p, name) => { await see(b(p, name), 900); await b(p, name).click(); };
  const scene = async (who, run) => {
    await who.page.reload();
    await who.page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
    await who.on(); await wait(600); await run(who.page); await wait(600); await who.off();
  };
  const ctx = p => p.locator("[name=context]");
  const agent = p => p.getByTestId("teacher-agent"), family = p => p.getByTestId("family-agent"), gap = p => p.getByTestId("gap-card");
  const simulate = async p => { await p.getByTestId("agent-error").waitFor(); await wait(1500); await press(p, "تابع بمحاكاة معلّمة"); };

  await scene(teacher, async p => {
    await see(p.getByTestId("observation-form"));
    for (const [k, v] of [["opportunities", "2"], ["independent", "2"], ["prompted", "0"]]) { await p.locator(`[name=${k}]`).fill(v); await wait(400); }
    await ctx(p).fill("اللعب بالمكعبات");
    await press(p, "حفظ الملاحظة");
    await see(p.getByTestId("save-result"), 1500);
  });
  await scene(parent, async p => {
    await see(p.getByTestId("observation-form"));
    await press(p, "طلبها بنفسه"); await press(p, "طلبها بعد تذكير");
    await ctx(p).fill("اللعب بالمكعبات");
    await press(p, "حفظ الملاحظة");
    await see(p.getByTestId("save-result"), 1500);
  });
  await scene(teacher, async p => { await see(gap(p), 4000); await press(p, "حلّل الفارق"); await simulate(p); await see(agent(p).getByText("بانتظار الأسرة"), 3000); });
  await scene(parent, async p => { await see(family(p), 2500); await press(p, "يوجد صوت تلفاز أو أجهزة"); await see(family(p).getByText("إجابتكم"), 2000); });
  await scene(teacher, async p => {
    await press(p, "أعدّ مسودة التجربة"); await simulate(p);
    await see(p.getByTestId("plan-change"), 5000);
    await press(p, "اعتماد وإرسال للأسرة"); await see(agent(p).getByText("بانتظار موافقة الأسرة"), 2000);
  });
  await scene(parent, async p => { await see(family(p), 4000); await press(p, "نوافق على التجربة"); await see(family(p).getByText("بانتظار بدء المعلم"), 2000); });
  await scene(teacher, async p => {
    await press(p, "ابدأ التجربة"); await see(agent(p).getByText("تجربة نشطة"), 2000);
    await press(p, "محاكاة ارتفاع البيت"); await see(gap(p).getByText("الفارق 20 نقطة"), 3000);
    await press(p, "اعرض نتيجة التجربة"); await see(p.getByTestId("outcome-card"), 6000);
  });

  // مدة كل إطار من توقيته الفعلي، مع حد أقصى يحذف زمن التبديل بين الحسابين
  const list = frames.map((f, i) => `file '${f.file.replaceAll("\\", "/")}'\nduration ${Math.min(6, Math.max(0.02, ((frames[i + 1]?.at ?? f.at + 2000) - f.at) / 1000))}`).join("\n");
  writeFileSync(join(dir, "list.txt"), `${list}\nfile '${frames.at(-1).file.replaceAll("\\", "/")}'\n`);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(dir, "list.txt"), "-vf", `fps=30,scale=${size.width}:${size.height}:force_original_aspect_ratio=decrease,pad=${size.width}:${size.height}:(ow-iw)/2:(oh-ih)/2,format=yuv420p`, "-c:v", "libx264", "-crf", "20", out]);
  console.log(`Recorded ${frames.length} frames to ${out}`);
} finally {
  await close();
  rmSync(dir, { recursive: true, force: true });
}
