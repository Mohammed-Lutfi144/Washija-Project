// محرّك التصوير: CDP screencast (JPEG 92) ← إطارات بتوقيتها الحقيقي ← ffmpeg (H.264 CRF 17، 30fps ثابتة).
// يحقن مؤشرًا مرئيًا وتأثير نقرة، ويحرّك المؤشر بمنحنى سلس، ويكتب ببطء، ويسجّل كل حدث بإحداثيات المخرج.
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./db.mjs";

export const BASE = (process.env.VIDEO_BASE_URL || "https://washijah.vercel.app").replace(/\/$/, "");
export const VIDEO = path.join(ROOT, "video");
export const RAW = path.join(VIDEO, "raw");
export const PROXY = path.join(VIDEO, "proxy");
export const STILLS = path.join(VIDEO, "stills");
export const FRAMES = path.join(VIDEO, ".frames");
export const CHECK = path.join(VIDEO, "check");
for (const d of [RAW, PROXY, STILLS, FRAMES, CHECK]) fs.mkdirSync(d, { recursive: true });

// سطح المكتب: نافذة CSS ‏1280×720 بكثافة 1.5 ← مخرج 1920×1080 فعلي (نص أوضح وواجهة تملأ الإطار)
export const DESKTOP = { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5, out: { w: 1920, h: 1080 } };
export const DESKTOP_STILL = { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2, out: { w: 3840, h: 2160 } };
export const PHONE = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  out: { w: 1170, h: 2532 },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = (a, b) => a + Math.random() * (b - a);
export { sleep };

let browser;
export async function getBrowser() {
  if (!browser) {
    browser = await chromium.launch({
      channel: "chrome", // Chrome الرسمي: H.264 لمشغّل يوتيوب + خطوط النظام
      headless: true,
      args: ["--hide-scrollbars", "--disable-notifications", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--lang=ar"],
    });
  }
  return browser;
}
export async function closeBrowser() {
  await browser?.close();
  browser = undefined;
}

// ---------------------------------------------------------------------------
// السكربت المحقون في كل صفحة: المؤشر، تأثير النقرة، اعتراض واتساب، إخفاء رابط الدعوة.
// ---------------------------------------------------------------------------
function overlayScript({ touch }) {
  if (window.top !== window) return; // لا شيء داخل الإطارات المضمّنة (مثل يوتيوب)
  const KEY = "__demo_cursor";
  const install = () => {
    if (document.getElementById("__demo_style")) return;
    const style = document.createElement("style");
    style.id = "__demo_style";
    style.textContent = `
      #__demo_cursor{position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;will-change:transform;transition:opacity .2s}
      .__demo_ripple{position:fixed;z-index:2147483646;pointer-events:none;border-radius:50%;
        border:3px solid rgba(194,56,111,.85);background:rgba(194,56,111,.18);transform:translate(-50%,-50%) scale(.3);
        animation:__demo_rip .6s ease-out forwards}
      @keyframes __demo_rip{to{transform:translate(-50%,-50%) scale(1.6);opacity:0}}
      #__demo_toast{position:fixed;inset-inline:0;bottom:28px;margin-inline:auto;width:max-content;max-width:90vw;z-index:2147483645;
        display:flex;align-items:center;gap:10px;padding:14px 22px;border-radius:16px;background:#1f9d55;color:#fff;
        font:600 17px/1.4 inherit;font-family:inherit;box-shadow:0 10px 30px rgba(0,0,0,.18);direction:rtl;
        animation:__demo_toast_in .35s ease-out}
      @keyframes __demo_toast_in{from{transform:translateY(16px);opacity:0}}
      /* رابط الدعوة لا يظهر في الفيديو */
      [data-invite-url]{font-size:0 !important}
      [data-invite-url]::after{content:"washijah.vercel.app/i/••••••••••••••••";font-size:14px;letter-spacing:.02em}
      nextjs-portal{display:none !important}
    `;
    document.documentElement.appendChild(style);

    const c = document.createElement("div");
    c.id = "__demo_cursor";
    c.innerHTML = touch
      ? `<div style="width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:rgba(46,35,48,.28);border:3px solid rgba(255,255,255,.95);box-shadow:0 2px 10px rgba(0,0,0,.25)"></div>`
      : `<svg width="30" height="30" viewBox="0 0 24 24" style="filter:drop-shadow(0 2px 3px rgba(0,0,0,.35));margin:-2px 0 0 -3px"><path d="M4 2.5 L4 19.5 L8.6 15.4 L11.6 22 L14.4 20.8 L11.5 14.3 L17.6 14.3 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
    document.documentElement.appendChild(c);
    let pos = null;
    try {
      pos = JSON.parse(sessionStorage.getItem(KEY) || "null");
    } catch {}
    const place = (x, y) => {
      c.style.transform = `translate(${x}px,${y}px)`;
      try {
        sessionStorage.setItem(KEY, JSON.stringify([x, y]));
      } catch {}
    };
    place(...(pos || [innerWidth * 0.62, innerHeight * 0.55]));
    if (touch && !pos) c.style.opacity = "0";
    window.__demoShow = (v) => (c.style.opacity = v ? "1" : "0");
    window.__demoHide = () => c.remove();
    addEventListener("mousemove", (e) => place(e.clientX, e.clientY), true);
    addEventListener(
      "mousedown",
      (e) => {
        const r = document.createElement("div");
        r.className = "__demo_ripple";
        const s = touch ? 70 : 54;
        Object.assign(r.style, { left: e.clientX + "px", top: e.clientY + "px", width: s + "px", height: s + "px" });
        document.documentElement.appendChild(r);
        setTimeout(() => r.remove(), 700);
      },
      true,
    );
  };

  // واتساب: لا مغادرة للصفحة، بل إشعار داخل الواجهة فقط
  const toast = () => {
    document.getElementById("__demo_toast")?.remove();
    const t = document.createElement("div");
    t.id = "__demo_toast";
    t.innerHTML = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4"><path d="M20 6 9 17l-5-5"/></svg><span>فُتح واتساب برسالة الدعوة الجاهزة</span>`;
    document.documentElement.appendChild(t);
    setTimeout(() => t.remove(), 4200);
  };
  const isWa = (u) => /^https?:\/\/(wa\.me|api\.whatsapp\.com|web\.whatsapp\.com)\//i.test(String(u || ""));
  const origOpen = window.open;
  window.open = function (u, ...rest) {
    if (isWa(u)) {
      toast();
      return null;
    }
    return origOpen.call(window, u, ...rest);
  };
  document.addEventListener(
    "click",
    (e) => {
      const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (a && isWa(a.href)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        toast();
      }
    },
    true,
  );

  if (document.documentElement) install();
  document.addEventListener("DOMContentLoaded", install);
}

export async function newContext(device, { storageState } = {}) {
  const b = await getBrowser();
  const { out, ...opts } = device;
  const ctx = await b.newContext({
    ...opts,
    locale: "ar-SA",
    timezoneId: "Asia/Riyadh",
    colorScheme: "light",
    reducedMotion: "no-preference",
    storageState,
  });
  await ctx.addInitScript(overlayScript, { touch: !!device.hasTouch });
  return ctx;
}

/** ينتظر اكتمال الصفحة: التحميل، الخطوط، واختفاء هياكل التحميل. */
export async function waitReady(page, { timeout = 30000 } = {}) {
  await page.waitForLoadState("load", { timeout });
  await page.evaluate(() => document.fonts.ready);
  await page
    .waitForFunction(
      () => ![...document.querySelectorAll('[aria-busy="true"], .animate-pulse')].some((el) => {
        if (el.closest("li") && el.classList.contains("rounded") && el.classList.contains("w-1.5")) return false; // مؤشر البث
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      }),
      null,
      { timeout, polling: 100 },
    )
    .catch(() => console.warn("  ! skeleton still visible after timeout"));
  // الصور الظاهرة
  await page
    .waitForFunction(() => [...document.images].every((i) => i.complete), null, { timeout: 10000, polling: 100 })
    .catch(() => {});
  await sleep(400);
}

// ---------------------------------------------------------------------------
// المشهد
// ---------------------------------------------------------------------------
export class Scene {
  constructor(page, { id, name, device, title }) {
    this.page = page;
    this.id = id;
    this.name = name; // مثل 01-login-desktop
    this.title = title;
    this.device = device;
    this.scale = device.out.w / device.viewport.width;
    this.touch = !!device.hasTouch;
    this.events = [];
    this.frames = [];
    this.mouse = { x: device.viewport.width * 0.62, y: device.viewport.height * 0.55 };
    this.dir = path.join(FRAMES, name);
    fs.rmSync(this.dir, { recursive: true, force: true });
    fs.mkdirSync(this.dir, { recursive: true });
  }

  now() {
    return (Date.now() - this.t0) / 1000;
  }
  rect(box) {
    if (!box) return null;
    const s = this.scale;
    return { x: Math.round(box.x * s), y: Math.round(box.y * s), w: Math.round(box.width * s), h: Math.round(box.height * s) };
  }
  log(type, desc, box = null, extra = {}) {
    const e = { t: +this.now().toFixed(3), type, desc, rect: this.rect(box), ...extra };
    this.events.push(e);
    console.log(`  [${e.t.toFixed(2)}s] ${type}: ${desc}`);
  }

  async start() {
    const { page } = this;
    this.cdp = await page.context().newCDPSession(page);
    let n = 0;
    this.pending = [];
    this.cdp.on("Page.screencastFrame", (f) => {
      const at = Date.now();
      this.cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
      const file = path.join(this.dir, `f${String(++n).padStart(6, "0")}.jpg`);
      this.frames.push({ file, at });
      this.pending.push(fs.promises.writeFile(file, Buffer.from(f.data, "base64")));
    });
    // مزامنة موضع المؤشر المحقون
    const pos = await page.evaluate(() => {
      try {
        return JSON.parse(sessionStorage.getItem("__demo_cursor") || "null");
      } catch {
        return null;
      }
    });
    if (pos) this.mouse = { x: pos[0], y: pos[1] };
    await page.mouse.move(this.mouse.x, this.mouse.y);
    this.t0 = Date.now();
    await this.cdp.send("Page.startScreencast", {
      format: "jpeg",
      quality: 92,
      maxWidth: this.device.out.w,
      maxHeight: this.device.out.h,
      everyNthFrame: 1,
    });
    // إجبار إطار أول حتى لو كانت الصفحة ساكنة
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    this.log("wait", "تثبيت الإطار الأول");
    await this.keepAlive(1500);
  }

  /** انتظار مع إبقاء الإطارات تتدفق (الشاشة الساكنة لا تُرسل إطارات، والتوقيت يُحسب من الطوابع). */
  async keepAlive(ms) {
    await sleep(ms);
  }

  async hold(ms, desc = "توقف") {
    this.log("wait", desc);
    await sleep(ms);
  }

  // ----- المؤشر -----
  async moveTo(x, y, { duration } = {}) {
    const from = { ...this.mouse };
    const dist = Math.hypot(x - from.x, y - from.y);
    if (dist < 2) return;
    const scaleDist = dist / (this.touch ? 0.35 : 1);
    const ms = duration ?? Math.min(1100, Math.max(350, 250 + scaleDist * 0.55));
    const steps = Math.max(12, Math.round(ms / 16));
    // منحنى بيزييه تربيعي بانحناء طفيف
    const mx = (from.x + x) / 2, my = (from.y + y) / 2;
    const nx = -(y - from.y) / (dist || 1), ny = (x - from.x) / (dist || 1);
    const bend = rand(-0.12, 0.12) * dist;
    const cx = mx + nx * bend, cy = my + ny * bend;
    if (this.touch) await this.page.evaluate(() => window.__demoShow?.(true));
    const t0 = Date.now();
    for (let i = 1; i <= steps; i++) {
      const lin = i / steps;
      const t = lin < 0.5 ? 4 * lin * lin * lin : 1 - Math.pow(-2 * lin + 2, 3) / 2; // easeInOutCubic
      const px = (1 - t) * (1 - t) * from.x + 2 * (1 - t) * t * cx + t * t * x;
      const py = (1 - t) * (1 - t) * from.y + 2 * (1 - t) * t * cy + t * t * y;
      await this.page.mouse.move(px, py);
      const target = t0 + (ms * i) / steps;
      const wait = target - Date.now();
      if (wait > 0) await sleep(wait);
    }
    this.mouse = { x, y };
  }

  async box(locator) {
    await locator.waitFor({ state: "visible", timeout: 30000 });
    await this.ensureInView(locator);
    const b = await locator.boundingBox();
    if (!b) throw new Error("element has no box");
    return b;
  }

  /** إن كان العنصر خارج الشاشة: تمرير سلس حتى يتوسطها. */
  async ensureInView(locator, { margin = 120 } = {}) {
    const b = await locator.boundingBox();
    const vh = this.device.viewport.height;
    if (!b) return;
    if (b.y >= margin && b.y + b.height <= vh - margin) return;
    const target = b.y + b.height / 2 - vh / 2;
    await this.scrollBy(target, { desc: null });
  }

  async hover(locator, desc) {
    const b = await this.box(locator);
    await this.moveTo(b.x + b.width / 2, b.y + b.height / 2);
    if (desc) this.log("hover", desc, b);
    return b;
  }

  async click(locator, desc, { pauseAfter = 900, offset } = {}) {
    const b = await this.box(locator);
    const x = offset ? b.x + offset.x : b.x + b.width / 2 + rand(-b.width * 0.08, b.width * 0.08);
    const y = offset ? b.y + offset.y : b.y + b.height / 2 + rand(-b.height * 0.12, b.height * 0.12);
    await this.moveTo(x, y);
    await sleep(rand(160, 260));
    this.log("click", desc, b);
    await this.page.mouse.down();
    await sleep(rand(70, 110));
    await this.page.mouse.up();
    if (this.touch) setTimeout(() => this.page.evaluate(() => window.__demoShow?.(false)).catch(() => {}), 650);
    await sleep(pauseAfter);
    return b;
  }

  /** قائمة منسدلة أصلية: نافذتها لا تُرسم في التصوير، فنحرّك المؤشر ونُظهر النقرة ونضبط القيمة. */
  async select(locator, value, desc, { pauseAfter = 900 } = {}) {
    const b = await this.box(locator);
    const x = b.x + b.width / 2, y = b.y + b.height / 2;
    await this.moveTo(x, y);
    await sleep(200);
    this.log("click", desc, b, { value });
    await this.page.evaluate(([x, y]) => window.dispatchEvent(new MouseEvent("mousedown", { clientX: x, clientY: y })), [x, y]);
    await locator.selectOption(value);
    await sleep(pauseAfter);
    return b;
  }

  /** حقل تاريخ: الكتابة فيه تتبع لغة المتصفح، فنضبطه مباشرة بعد النقر. */
  async fillDate(locator, iso, desc, { pauseAfter = 800 } = {}) {
    const b = await this.box(locator);
    await this.moveTo(b.x + b.width * 0.5, b.y + b.height / 2);
    await sleep(200);
    this.log("type", desc, b, { text: iso });
    await this.page.evaluate(([x, y]) => window.dispatchEvent(new MouseEvent("mousedown", { clientX: x, clientY: y })), [b.x + b.width * 0.5, b.y + b.height / 2]);
    await locator.fill(iso);
    await sleep(pauseAfter);
    return b;
  }

  /** كتابة بطيئة (70–110ms للحرف). secret=true: لا يُسجَّل النص. */
  async type(locator, text, desc, { secret = false, click = true, pauseAfter = 700 } = {}) {
    let b;
    if (click) b = await this.click(locator, desc ? `نقر: ${desc}` : "نقر على الحقل", { pauseAfter: 300 });
    else b = await this.box(locator);
    this.log("type", desc ?? (secret ? "كتابة كلمة المرور" : "كتابة"), b, secret ? {} : { text });
    for (const ch of text) {
      await this.page.keyboard.type(ch);
      await sleep(rand(70, 110) + (ch === " " && Math.random() < 0.15 ? rand(80, 200) : 0));
    }
    await sleep(pauseAfter);
    return b;
  }

  /** تمرير سلس بـ requestAnimationFrame (منحنى easeInOut). */
  async scrollBy(dy, { duration, desc = "تمرير" } = {}) {
    const { page } = this;
    const real = await page.evaluate((dy) => {
      const max = document.documentElement.scrollHeight - innerHeight;
      return Math.max(0, Math.min(max, scrollY + dy)) - scrollY;
    }, dy);
    if (Math.abs(real) < 2) return;
    const ms = duration ?? Math.min(4000, Math.max(700, Math.abs(real) * (this.touch ? 3.2 : 2.2)));
    if (desc) this.log("scroll", desc, { x: 0, y: 0, width: this.device.viewport.width, height: this.device.viewport.height }, { dy: Math.round(real * this.scale), duration: +(ms / 1000).toFixed(2) });
    await page.evaluate(
      ({ dy, ms }) =>
        new Promise((res) => {
          const y0 = scrollY;
          const t0 = performance.now();
          const html = document.documentElement;
          const prev = html.style.scrollBehavior;
          html.style.scrollBehavior = "auto";
          const step = (now) => {
            const p = Math.min(1, (now - t0) / ms);
            const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
            scrollTo(0, y0 + dy * e);
            if (p < 1) requestAnimationFrame(step);
            else {
              html.style.scrollBehavior = prev;
              res();
            }
          };
          requestAnimationFrame(step);
        }),
      { dy: real, ms },
    );
    await sleep(250);
  }

  /** تمرير بطيء إلى أن يكون العنصر في موضع محدد من الشاشة (0 أعلى، 0.5 الوسط). */
  async scrollTo(locator, desc, { at = 0.15, duration } = {}) {
    await locator.waitFor({ state: "attached", timeout: 30000 });
    const b = await locator.boundingBox();
    if (!b) return;
    await this.scrollBy(b.y - this.device.viewport.height * at, { desc, duration });
    return locator.boundingBox();
  }

  async navigate(url, desc) {
    this.log("navigate", desc, null, { url: url.replace(/\/i\/[^/?#]+/, "/i/<token>") });
    await this.page.goto(url.startsWith("http") ? url : BASE + url);
    await waitReady(this.page);
  }

  async waitFor(fn, desc, opts) {
    this.log("wait", desc);
    await fn(opts);
    await sleep(300);
  }

  async stop() {
    this.log("wait", "تثبيت الإطار الأخير");
    await sleep(1500);
    const end = Date.now();
    await this.cdp.send("Page.stopScreencast").catch(() => {});
    await Promise.all(this.pending);
    await this.cdp.detach().catch(() => {});
    this.duration = (end - this.t0) / 1000;
    return this.encode(end);
  }

  async encode(end) {
    const frames = this.frames;
    if (!frames.length) throw new Error(`${this.name}: no frames captured`);
    // تسلسل ثابت 30fps: كل إطار مخرج = آخر إطار التُقط حتى لحظته (روابط صلبة، بلا نسخ)
    const seq = path.join(this.dir, "seq");
    fs.mkdirSync(seq, { recursive: true });
    const total = Math.round(((end - this.t0) / 1000) * 30);
    let j = 0;
    for (let k = 0; k < total; k++) {
      const t = this.t0 + (k * 1000) / 30;
      while (j + 1 < frames.length && frames[j + 1].at <= t) j++;
      const dst = path.join(seq, `s${String(k).padStart(6, "0")}.jpg`);
      try {
        fs.linkSync(frames[j].file, dst);
      } catch {
        fs.copyFileSync(frames[j].file, dst);
      }
    }
    const { w, h } = this.device.out;
    const out = path.join(RAW, `${this.name}.mp4`);
    // JPEG بمدى كامل ← yuv420p بمدى قياسي (tv) ومساحة BT.709، كي لا تتغير الألوان في برامج المونتاج
    const vf = `scale=${w}:${h}:flags=lanczos:force_original_aspect_ratio=decrease:in_range=pc:out_range=tv,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=white,format=yuv420p`;
    await ffmpeg(["-y", "-framerate", "30", "-i", path.join(seq, "s%06d.jpg"), "-vf", vf, "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-profile:v", "high", "-r", "30", "-pix_fmt", "yuv420p", ...COLOR, "-movflags", "+faststart", "-an", out]);
    // نسخة خفيفة 720p
    const pw = w > h ? 1280 : 720;
    const prox = path.join(PROXY, `${this.name}.mp4`);
    await ffmpeg(["-y", "-i", out, "-vf", `scale=${pw}:-2:flags=lanczos`, "-c:v", "libx264", "-preset", "medium", "-crf", "26", "-pix_fmt", "yuv420p", ...COLOR, "-movflags", "+faststart", "-an", prox]);
    const probe = await ffprobe(out);
    const meta = {
      id: this.id,
      file: `raw/${this.name}.mp4`,
      proxy: `proxy/${this.name}.mp4`,
      title: this.title,
      device: this.touch ? "phone" : "desktop",
      duration: probe.duration,
      width: probe.width,
      height: probe.height,
      fps: 30,
      css_viewport: this.device.viewport,
      device_scale_factor: this.device.deviceScaleFactor,
      coord_scale: this.scale,
      captured_frames: frames.length,
      size_bytes: fs.statSync(out).size,
      proxy_size_bytes: fs.statSync(prox).size,
      recorded_at: new Date(this.t0).toISOString(),
      base_url: BASE,
      events: this.events,
    };
    fs.writeFileSync(path.join(RAW, `${this.name}.json`), JSON.stringify(meta, null, 2));
    fs.rmSync(this.dir, { recursive: true, force: true });
    console.log(`  ✓ ${out} (${meta.duration.toFixed(1)}s, ${meta.width}x${meta.height}, ${(meta.size_bytes / 1e6).toFixed(1)}MB, ${frames.length} frames)`);
    return meta;
  }
}

export const COLOR = ["-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709"];

export function ffmpeg(args) {
  return new Promise((res, rej) => {
    const p = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", ...args], { stdio: ["ignore", "inherit", "inherit"] });
    p.on("exit", (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exited ${c}`))));
  });
}
export function ffprobe(file) {
  return new Promise((res, rej) => {
    let out = "";
    const p = spawn("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", file]);
    p.stdout.on("data", (d) => (out += d));
    p.on("exit", (c) => {
      if (c) return rej(new Error("ffprobe failed"));
      const j = JSON.parse(out);
      res({ width: j.streams[0].width, height: j.streams[0].height, duration: +(+j.format.duration).toFixed(3) });
    });
  });
}

/** يستخرج إطارات للفحص البصري (نسب من المدة). */
export async function extractCheckFrames(meta, fractions = [0.03, 0.28, 0.5, 0.72, 0.97]) {
  const file = path.join(VIDEO, meta.file);
  const name = path.basename(meta.file, ".mp4");
  const outs = [];
  for (const [i, f] of fractions.entries()) {
    const t = Math.max(0, Math.min(meta.duration - 0.1, meta.duration * f));
    const o = path.join(CHECK, `${name}-${i + 1}.jpg`);
    const sc = meta.width > meta.height ? "1280:-2" : "-2:1280";
    await ffmpeg(["-y", "-ss", t.toFixed(2), "-i", file, "-frames:v", "1", "-vf", `scale=${sc}`, "-q:v", "3", o]);
    outs.push(o);
  }
  return outs;
}

/** دخول باسم المستخدم خارج التصوير (لتهيئة جلسة). كلمة المرور تُقرأ من البيئة ولا تُطبع. */
export async function loginQuick(page, username) {
  await page.goto(BASE + "/login");
  await page.fill("#username", username);
  await page.fill("#password", process.env.DEMO_PASSWORD);
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 }), page.getByRole("button", { name: "دخول", exact: true }).click()]);
  await waitReady(page);
}
