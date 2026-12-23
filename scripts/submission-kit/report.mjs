// التقرير الملخّص PDF بمقاس A4 من docs/submission/agent-summary-report.md والمخططات.
// node scripts/submission-kit/report.mjs [--fonts=<مجلد static في .next>]
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, join } from "node:path";
const { chromium } = createRequire(new URL("../demo-video/package.json", import.meta.url))("playwright-core");
const stat = process.argv.find(a => a.startsWith("--fonts="))?.slice(8) ?? ".next/static", kit = "docs/submission/kit";
const css = readdirSync(join(stat, "chunks")).filter(f => f.endsWith(".css")).map(f => readFileSync(join(stat, "chunks", f), "utf8")).join("");
const faces = [...css.matchAll(/@font-face\{[^}]*\}/g)].map(m => m[0]).filter(f => /unicode-range:U\+\?\?/.test(f)).map(f => `@font-face{font-family:Plex;font-weight:${f.match(/font-weight:(\d+)/)[1]};src:url(data:font/woff2;base64,${readFileSync(join(stat, "media", basename(f.match(/url\(([^)]+)\)/)[1]))).toString("base64")})}`).join("");
const img = p => `data:image/png;base64,${readFileSync(p).toString("base64")}`;
const inline = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(https:\/\/[^\s]+)/g, '<a href="$1">$1</a>');
const md = readFileSync("docs/submission/agent-summary-report.md", "utf8").replace(/\r/g, "");
const [, title, ...blocks] = md.split(/^# (.+)$/m).flatMap((x, i) => i === 2 ? x.trim().split(/\n\n+/) : [x]);
const html = blocks.slice(1).map(b => {
  const rows = b.split("\n");
  if (b.startsWith("## ")) return `<h2>${inline(b.slice(3))}</h2>`;
  if (b.startsWith("![")) return `<img class="wide" src="${img(join("docs/submission", b.match(/\((.+)\)/)[1]))}">`;
  if (b.startsWith("|")) { const [h, , ...r] = rows.map(x => x.slice(1, -1).split("|").map(c => inline(c.trim()))); return `<table><tr>${h.map(c => `<th>${c}</th>`).join("")}</tr>${r.map(x => `<tr>${x.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</table>`; }
  if (/^(- |\d+\. )/.test(b)) { const tag = b[0] === "-" ? "ul" : "ol"; return `<${tag}>${rows.map(x => `<li>${inline(x.replace(/^(- |\d+\. )/, ""))}</li>`).join("")}</${tag}>`; }
  return `<p>${inline(b)}</p>`;
}).join("").replace(/<h2>/g, "</section><section><h2>").replace("</section>", "") + "</section>";
const [sub, link] = blocks[0].split("\n");
const page_ = `<style>${faces}
@page{size:A4;margin:15mm 17mm 16mm}*{box-sizing:border-box}body{margin:0;font:400 10.4pt/1.5 Plex;color:#2e2330}
header{display:flex;align-items:center;gap:18px;background:#c2386f;color:#fff;border-radius:14px;padding:16px 22px;margin-bottom:12px}
header img{height:58px}h1{font-size:19pt;line-height:1.2;margin:0}header p{margin:3px 0 0;font-size:9.6pt}header a{color:#fff}
h2{font-size:13.2pt;color:#a82d5c;margin:13px 0 4px;break-after:avoid}p{margin:0 0 6.5px}ul,ol{margin:0 0 6px;padding-left:18px}li{margin-bottom:2.5px}li,tr,p{break-inside:avoid}a{color:#a82d5c}
b{font-weight:600}.wide{display:block;width:86%;margin:4px auto 8px;border:1px solid #f3dce6;border-radius:10px;break-inside:avoid}
table{width:100%;border-collapse:collapse;margin:4px 0 8px;font-size:9.6pt}th{background:#ffeaf2;color:#a82d5c;text-align:left}th,td{padding:5px 9px;border:1px solid #f3dce6;vertical-align:top}td:first-child{width:43%}
</style><header><img src="${img("public/brand/logo-white.png")}"><div><h1>${inline(title)}</h1><p>${inline(sub)}<br>${inline(link)}</p></div></header>${html}`;
mkdirSync(join(kit, "report"), { recursive: true });
writeFileSync(join(kit, "report/agent-summary-report.md"), md.replaceAll("](kit/", "](../"));
const browser = await chromium.launch({ channel: "chrome", headless: true }), page = await browser.newPage();
await page.setContent(`<html lang="en"><head><title>Washijah: Skill Generalization Agent. Summary report</title></head><body>${page_}</body></html>`);
await page.evaluate(() => document.fonts.ready);
await page.pdf({ path: join(kit, "report/agent-summary-report.pdf"), preferCSSPageSize: true, printBackground: true, tagged: true, displayHeaderFooter: true, headerTemplate: "<span></span>", footerTemplate: `<div style="width:100%;font-size:8px;color:#6b5f6f;padding:0 17mm;display:flex;justify-content:space-between"><span>Washijah · Internationals team</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>` });
await Promise.race([browser.close(), new Promise(r => setTimeout(r, 4000))]); process.exit();
