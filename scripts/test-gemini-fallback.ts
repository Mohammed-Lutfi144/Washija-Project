/**
 * النموذج الاحتياطي لذكاء الموقع، عبر مكتبة Gemini الفعلية وخادم محلي يحاكي الخدمة. لا شبكة ولا مفتاح حقيقي.
 * التشغيل: npm run test:ai:fallback
 */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { z } from "zod";

type Mode = 429 | 503 | 400 | "hang" | "bad-json" | "ok";
let first: Mode = "ok", second: Mode = "ok", hits: string[] = [];
const reply = (text: string) => JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text }] }, finishReason: "STOP" }] });

const server = createServer((req, res) => {
  const [, model, method] = req.url!.match(/models\/([^:]+):(\w+)/)!;
  hits.push(model);
  const mode = hits.length === 1 ? first : second;
  req.resume().on("end", () => {
    if (mode === "hang") return; // يقطعه إلغاء العميل
    if (typeof mode === "number") return void res.writeHead(mode, { "content-type": "application/json" }).end(JSON.stringify({ error: { code: mode, message: "simulated", status: "X" } }));
    const body = reply(mode === "bad-json" ? "{" : method === "streamGenerateContent" ? "مرحبًا" : '{"a":"نعم"}');
    if (method === "streamGenerateContent") res.writeHead(200, { "content-type": "text/event-stream" }).end(`data: ${body}\n\n`);
    else res.writeHead(200, { "content-type": "application/json" }).end(body);
  });
});

async function main() {
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  process.env.GOOGLE_GEMINI_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.GEMINI_API_KEY = "simulated";
  process.env.GEMINI_MODEL = "main-model";
  delete process.env.GEMINI_FALLBACK_MODEL;
  console.error = () => {}; // سجل الفشل متوقع هنا
  const { AIError, callJSON, streamText } = await import("../lib/ai/gemini");
  const LITE = "gemini-3.5-flash-lite";

  const json = () => callJSON("test", { system: "s", user: "u" }, z.object({ a: z.string() }), { timeoutMs: 300 }).then((r) => r.a, (e) => (e instanceof AIError ? "AIError:" + e.kind : e));
  const chat = async () => {
    let out = "";
    try {
      for await (const part of streamText("test", "s", [{ role: "user", text: "u" }])) out += part;
    } catch (e) {
      return e instanceof AIError ? "AIError:" + e.kind : e;
    }
    return out;
  };
  const check = async (name: string, run: () => Promise<unknown>, a: Mode, b: Mode, result: string, models: string[]) => {
    [first, second, hits] = [a, b, []];
    assert.deepEqual([await run(), hits], [result, models], name);
    console.log("PASS  " + name);
  };

  await check("json: works on the first model", json, "ok", "ok", "نعم", ["main-model"]);
  await check("json: 429 moves to the fallback model", json, 429, "ok", "نعم", ["main-model", LITE]);
  await check("json: 503 moves to the fallback model", json, 503, "ok", "نعم", ["main-model", LITE]);
  await check("json: timeout moves to the fallback model", json, "hang", "ok", "نعم", ["main-model", LITE]);
  await check("json: invalid output is corrected on the same model", json, "bad-json", "ok", "نعم", ["main-model", "main-model"]);
  await check("json: both busy ends in AIError, so the existing fallback report is used", json, 429, 503, "AIError:api", ["main-model", LITE]);
  await check("chat: works on the first model", chat, "ok", "ok", "مرحبًا", ["main-model"]);
  await check("chat: 429 moves to the fallback model", chat, 429, "ok", "مرحبًا", ["main-model", LITE]);
  await check("chat: 503 moves to the fallback model", chat, 503, "ok", "مرحبًا", ["main-model", LITE]);
  await check("chat: both busy ends in AIError, so the existing reply is used", chat, 429, 429, "AIError:api", ["main-model", LITE]);
  await check("chat: a bad request is not retried", chat, 400, "ok", "AIError:api", ["main-model"]);
  process.env.GEMINI_FALLBACK_MODEL = "chosen-model";
  await check("GEMINI_FALLBACK_MODEL overrides the default", chat, 429, "ok", "مرحبًا", ["main-model", "chosen-model"]);
  // آخرًا لأنه ينتظر مهلة المساعد الفعلية (20 ث)
  await check("chat: timeout moves to the fallback model", chat, "hang", "ok", "مرحبًا", ["main-model", "chosen-model"]);
}
main().then(() => process.exit(0), (e) => { console.log(e); process.exit(1); });
