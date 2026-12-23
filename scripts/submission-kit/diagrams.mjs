// مخططات حزمة التسليم: SVG (بخط مضمّن) وPNG بخلفية بيضاء وأخرى شفافة. يحتاج npm run build مرة لخط IBM Plex.
// node scripts/submission-kit/diagrams.mjs --out=<مجلد> [--fonts=<مجلد static في .next>]
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, join } from "node:path";
const { chromium } = createRequire(new URL("../demo-video/package.json", import.meta.url))("playwright-core");
const opt = (k, d) => process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const out = opt("out"), stat = opt("fonts", ".next/static");
mkdirSync(out, { recursive: true });
const css = readdirSync(join(stat, "chunks")).filter(f => f.endsWith(".css")).map(f => readFileSync(join(stat, "chunks", f), "utf8")).join("");
const fonts = {};
for (const [face] of css.matchAll(/@font-face\{[^}]*\}/g)) if (/unicode-range:U\+\?\?/.test(face)) fonts[face.match(/font-weight:(\d+)/)[1]] = readFileSync(join(stat, "media", basename(face.match(/url\(([^)]+)\)/)[1]))).toString("base64");
const fontCss = [400, 600, 700].map(w => `@font-face{font-family:"Plex";font-weight:${w};src:url(data:font/woff2;base64,${fonts[w]}) format("woff2")}`).join("");

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 });
await page.setContent(`<style>${fontCss}body{margin:0}svg{display:block}</style><p style="font-family:Plex">a<b>a</b><span style="font-weight:600">a</span></p>`);
await page.evaluate(() => document.fonts.ready);
const made = await page.evaluate(() => {
  const C = { ink: "#2e2330", muted: "#6b5f6f", line: "#d9b9c8", pink: "#c2386f", pinkInk: "#a82d5c" };
  const TONE = { pink: ["#ffeaf2", "#c2386f", "#a82d5c"], sky: ["#ebf3fb", "#7fb3e6", "#47618a"], lav: ["#f4f0fb", "#b9a3e3", "#65547f"], green: ["#e3f1ec", "#4fa68a", "#356356"], amber: ["#fdf4e2", "#f5b84b", "#77582f"], white: ["#ffffff", "#e6c8d5", "#2e2330"] };
  const F = `Plex, 'IBM Plex Sans', 'Segoe UI', Arial, sans-serif`, ctx = document.createElement("canvas").getContext("2d"), issues = [];
  const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const width = (s, size, w) => { ctx.font = `${w} ${size}px Plex`; return ctx.measureText(s).width; };
  const wrap = (s, max, size, w) => { const rows = [""]; for (const word of s.split(" ")) { const next = rows.at(-1) ? rows.at(-1) + " " + word : word; if (width(next, size, w) > max && rows.at(-1)) rows.push(word); else rows[rows.length - 1] = next; } return rows; };
  const text = (x, y, s, size, { w = 400, fill = C.ink, anchor = "start", mono = false } = {}) => `<text x="${x}" y="${y}" font-size="${size}" font-weight="${w}" fill="${fill}" text-anchor="${anchor}"${mono ? ` font-family="Consolas, 'Courier New', monospace"` : ""}>${esc(s)}</text>`;
  /** بطاقة: عنوان ثم فقرات ملتفة. تسجّل أي نص يخرج من الإطار. */
  function card(x, y, w, h, tone, title, body, { n, size = 23, titleSize = 29, center = false, mono = false } = {}) {
    const [bg, stroke, ink] = TONE[tone], pad = 26, tx = center ? x + w / 2 : x + pad, anchor = center ? "middle" : "start";
    let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="22" fill="${bg}" stroke="${stroke}" stroke-width="2.5"/>`, ty = y + pad + titleSize * .85;
    if (n) { s += `<circle cx="${x + pad + 17}" cy="${ty - titleSize * .32}" r="19" fill="${stroke}"/>` + text(x + pad + 17, ty - titleSize * .32 + 7.5, String(n), 21, { w: 700, fill: "#fff", anchor: "middle" }); }
    const head = wrap(title, w - 2 * pad - (n ? 48 : 0), titleSize, 700);
    head.forEach((r, i) => { s += text(n ? x + pad + 48 : tx, ty + i * titleSize * 1.2, r, titleSize, { w: 700, fill: ink, anchor: n ? "start" : anchor, mono }); });
    ty += (head.length - 1) * titleSize * 1.2 + titleSize * .55;
    for (const p of [].concat(body ?? [])) { for (const r of wrap(p, w - 2 * pad, size, 400)) { ty += size * 1.32; s += text(tx, ty, r, size, { anchor }); } ty += size * .28; }
    if (ty > y + h - 12) issues.push(`${title}: text ends at ${Math.round(ty)}, box at ${y + h}`);
    return s;
  }
  const arrow = (d, { color = C.pink, dash = false, both = false } = {}) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"${dash ? ` stroke-dasharray="4 11"` : ""} marker-end="url(#a)"${both ? ` marker-start="url(#a)"` : ""}/>`;
  const label = (x, y, s, { size = 21, fill = C.muted, w = 600 } = {}) => { const tw = width(s, size, w) + 26; return `<rect x="${x - tw / 2}" y="${y - size}" width="${tw}" height="${size * 1.75}" rx="${size * .87}" fill="#fff" stroke="${C.line}" stroke-width="1.5"/>` + text(x, y + size * .28, s, size, { fill, w, anchor: "middle" }); };
  const doc = (w, h, title, sub, body) => ({ w, h, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="${F}"><title>${esc(title)}</title><defs><style>/*FONTS*/</style><marker id="a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${C.pink}"/></marker></defs><!--BG-->${text(70, 92, title, 46, { w: 700, fill: C.pinkInk })}${text(70, 136, sub, 25, { fill: C.muted })}${body}</svg>` });

  // ---- 1. الحلقة ----
  const W = 395, H = 262, X = [70, 532, 993, 1455], Y1 = 190, Y2 = 690;
  const at = (i, y) => [X[i], y, W, H];
  let loop = card(...at(0, Y1), "pink", "Trigger", ["A new observation, a family's answer, a rejection, or a date that is due"], { n: 1 })
    + card(...at(1, Y1), "pink", "Gather context", ["Tools read the week's totals, recall past trials and calculate the gap"], { n: 2 })
    + card(...at(2, Y1), "pink", "Decide", ["Wait, ask the family, suggest one change, hand over, or review a trial"], { n: 3 })
    + card(...at(3, Y1), "pink", "Act or ask approval", ["Sends one question, or drafts one change as a plan. Never starts a plan itself"], { n: 4 })
    + card(...at(3, Y2), "lav", "Teacher & family approve", ["The teacher first, then the family. Either side can refuse or stop"], { n: 5 })
    + card(...at(2, Y2), "lav", "Trial", ["One small change for one week, in one place"], { n: 6 })
    + card(...at(1, Y2), "sky", "Scheduled check", ["Runs once a day with no page open. Finds late replies and due reviews"], { n: 7 })
    + card(...at(0, Y2), "green", "Measure before / after", ["School and home are compared separately. The result goes to both sides"], { n: 8 });
  for (const i of [0, 1, 2]) loop += arrow(`M${X[i] + W + 6} ${Y1 + H / 2}H${X[i + 1] - 8}`) + arrow(`M${X[i + 1] - 6} ${Y2 + H / 2}H${X[i] + W + 8}`);
  loop += arrow(`M${X[3] + 280} ${Y1 + H + 6}V${Y2 - 8}`) + arrow(`M${X[0] + 100} ${Y2 - 6}V${Y1 + H + 8}`)
    + arrow(`M${X[3] + 110} ${Y1 + H + 6}V${Y1 + H + 92}H${X[0] + 270}V${Y1 + H + 8}`, { dash: true })
    + label(960, Y1 + H + 92, "The family's answer starts a new run")
    + text(960, Y1 + H + 176, "One goal: a skill used in one place also appears in the other", 29, { w: 700, fill: C.ink, anchor: "middle" });
  [["pink", "Agent"], ["lav", "People"], ["sky", "Clock"], ["green", "Result"]].forEach(([t, s], i) => { const x = 1330 + i * 135; loop += `<rect x="${x}" y="70" width="24" height="24" rx="7" fill="${TONE[t][0]}" stroke="${TONE[t][1]}" stroke-width="2.5"/>` + text(x + 33, 90, s, 22, { fill: C.muted }); });

  // ---- 2. البنية ----
  let arch = card(70, 250, 380, 190, "white", "Web app", ["Phone and desktop browser", "Agent pages: English and Arabic"], { titleSize: 30 })
    + card(70, 640, 380, 190, "white", "Android app", ["Opens the same site", "(Trusted Web Activity)"], { titleSize: 30 });
  arch += `<rect x="600" y="190" width="600" height="780" rx="28" fill="none" stroke="${C.line}" stroke-width="2.5" stroke-dasharray="10 9"/>` + text(632, 236, "Vercel", 27, { w: 700, fill: C.muted });
  arch += card(632, 262, 536, 180, "pink", "Next.js 16", ["Pages and server actions. Roles are checked before every read and write"], { titleSize: 30 })
    + card(632, 482, 536, 240, "pink", "Agent run (server)", ["Reads totals, decides, checks the output, saves each step", "Starts after the reply is sent, so saving never waits for the model"], { titleSize: 30 })
    + card(632, 762, 536, 180, "sky", "Vercel Cron", ["Once a day, 04:00 UTC: late replies, due reviews, ended trials"], { titleSize: 30 });
  arch += card(1370, 190, 480, 290, "green", "Supabase", ["Postgres: 20 tables", "Row-level security on every table: teachers see their students, families see their child", "Auth: accounts and sessions"], { titleSize: 30 });
  arch += `<rect x="1350" y="540" width="520" height="430" rx="28" fill="none" stroke="${C.line}" stroke-width="2.5" stroke-dasharray="10 9"/>` + text(1382, 586, "Who writes the text", 27, { w: 700, fill: C.muted })
    + card(1382, 608, 456, 92, "lav", "1. Gemini, primary model", [], { titleSize: 26 }) + card(1382, 734, 456, 92, "lav", "2. Gemini, fallback model", [], { titleSize: 26 }) + card(1382, 860, 456, 92, "amber", "3. Fixed rules, no model", [], { titleSize: 26 })
    + arrow("M1610 704V726") + arrow("M1610 830V852");
  arch += arrow("M456 345H590") + arrow("M456 735H590") + arrow("M900 448V472") + arrow("M900 756V732") + arrow("M1176 340H1360", { both: true }) + arrow("M1176 600H1340", { both: true });
  arch += label(1268, 300, "SQL + RLS") + label(1258, 560, "Totals + answer", { size: 19 });
  arch += text(960, 1030, "The model receives totals, the chosen answer and short notes. The child's registered name is removed from notes first.", 24, { fill: C.muted, anchor: "middle" });

  // ---- 3. الأدوات ----
  const T = [["read_totals", "Reads this week's counts for school and home. No free text", "Database"], ["load_memory", "Recalls earlier questions, rejected plans and finished trials", "Database"], ["calculate_gap", "Calculates each rate and the gap in code, not in the model", "Code"], ["scan_note", "Looks for signs of concern and for text that tries to instruct the AI", "Code"], ["search_knowledge", "Finds guidance for the skill in the knowledge base", "Database"], ["ask_model", "Asks Gemini for one question or one plan, in both languages", "Gemini"], ["check_output", "Checks the text against the safety rules and the allowed changes", "Code"], ["compare_trial", "Compares before and after, each place separately", "Code"], ["decide", "Records the decision: wait, ask, suggest, hand over or review", "Code"]];
  let tools = "";
  T.forEach(([name, what, kind], i) => { const y = 180 + i * 94, tone = { Database: "green", Code: "pink", Gemini: "lav" }[kind];
    tools += `<rect x="70" y="${y}" width="1780" height="80" rx="18" fill="${TONE[tone][0]}" stroke="${TONE[tone][1]}" stroke-width="2"/>` + text(104, y + 50, name, 29, { w: 700, fill: TONE[tone][2], mono: true }) + text(470, y + 50, what, 28) + text(1816, y + 50, kind, 24, { w: 600, fill: TONE[tone][2], anchor: "end" });
    if (470 + width(what, 28, 400) > 1660) issues.push("tool row " + name); });

  // ---- 4. الحدود ----
  const GW = 425, GH = 345, GX = [70, 522, 973, 1425], G = [
    ["pink", "Step limits", ["At most 12 steps in a run", "2 model calls, plus 1 if the fallback is busy", "10 seconds of model time, then rules finish"]],
    ["pink", "No duplicates", ["The same event never runs twice", "The family is not asked again while an answer is on file", "A rejected change is not repeated that week"]],
    ["sky", "Call limits", ["8 runs per user per minute", "60 model calls a day for the public demo, then rules", "Demo restart: once a minute"]],
    ["lav", "Prompt injection", ["Notes are data, not instructions", "Text that looks like an instruction is withheld from the model", "Every answer is checked against fixed rules"]],
    ["amber", "Signs of concern", ["A note with signs of concern stops the run", "It goes to the teacher, and no model is called", "No diagnosis, medicine or links"]],
    ["green", "Privacy", ["Teachers see their students, families see their child", "The database enforces it", "The step log holds codes and numbers, not notes"]],
    ["lav", "Human approval", ["The teacher approves, then the family", "The database blocks a trial without both", "Any edit cancels earlier approvals"]],
    ["amber", "Knows when to stop", ["Two rejections in a week: the teacher decides", "Too little data: it waits", "Goal reached in both places: it stops"]]];
  const guard = G.map(([t, h, b], i) => card(GX[i % 4], 190 + Math.floor(i / 4) * (GH + 34), GW, GH, t, h, b.map(x => "•  " + x), { size: 25, titleSize: 32 })).join("");

  return { issues, docs: {
    "agent-loop": doc(1920, 1010, "The agent loop", "It starts from events, not from a chat, and it comes back to check the result", loop),
    architecture: doc(1920, 1080, "Architecture", "One Next.js app, one database, and a model that can be replaced by rules at any time", arch),
    tools: doc(1920, 1060, "The agent's tools", "Names as they appear in the code (lib/agent/core.ts). Each run saves the tools it used, their results and timings", tools),
    guardrails: doc(1920, 966, "Guardrails", "Enforced in code and in the database, not only in the prompt", guard),
  } };
});
if (made.issues.length) console.log("LAYOUT", made.issues);
for (const [name, { w, h, svg }] of Object.entries(made.docs)) {
  const full = svg.replace("/*FONTS*/", fontCss);
  writeFileSync(join(out, name + ".svg"), full.replace("<!--BG-->", ""));
  for (const [suffix, bg] of [["", `<rect width="${w}" height="${h}" fill="#fff"/>`], ["-transparent", ""]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.setContent(`<style>${fontCss}body{margin:0;background:transparent}svg{display:block}</style>${full.replace("<!--BG-->", bg)}`);
    await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(150);
    await page.screenshot({ path: join(out, name + suffix + ".png"), omitBackground: true });
  }
}
console.log("done", Object.keys(made.docs).join(" "));
await Promise.race([browser.close(), new Promise(r => setTimeout(r, 4000))]); process.exit();
