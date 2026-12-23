import "server-only";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { z } from "zod";
import { fallbackModel, isServiceFailure } from "./fallback-model";

/** خطأ معروف يلتقطه المستدعي ليستخدم البديل (التقرير الاحتياطي مثلًا). */
export class AIError extends Error {
  constructor(
    message: string,
    readonly kind: "config" | "api" | "timeout" | "invalid_output",
  ) {
    super(message);
    this.name = "AIError";
  }
}

const TIMEOUT_MS = 20_000;

let client: GoogleGenAI | null = null;
function getClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !process.env.GEMINI_MODEL) throw new AIError("Gemini is not configured", "config");
  client ??= new GoogleGenAI({ apiKey });
  return client;
}

export type Prompt = { system: string; user: string };

/** قيود الأطوال والأعداد تُعقّد المخطط فيرفضه Gemini («too many states»)؛ نرسل الأنواع والحقول والقيم المسموحة فقط،
 * ويبقى التحقق الكامل بـ Zod على الخادم. */
const HEAVY_KEYS = new Set(["maxLength", "minLength", "maxItems", "minItems", "minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "pattern", "format"]);
export function forGemini(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(forGemini);
  if (node && typeof node === "object") {
    return Object.fromEntries(
      Object.entries(node as Record<string, unknown>)
        .filter(([k]) => !HEAVY_KEYS.has(k) && k !== "$schema")
        .map(([k, v]) => [k, forGemini(v)]),
    );
  }
  return node;
}

/** تسجيل في الخادم دون أي نصوص من المدخلات أو المخرجات (بيانات أطفال). */
function logFailure(task: string, attempt: number, kind: string, err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(`[ai] ${task} attempt ${attempt} failed (${kind}): ${msg.replace(/\s+/g, " ").slice(0, 160)}`);
}

/**
 * يستدعي Gemini بمخرج JSON مقيد بمخطط Zod، ويتحقق منه.
 * عند الفشل يعيد المحاولة مرة واحدة: على النموذج الاحتياطي إن كان السبب حصة أو ازدحامًا أو مهلة،
 * وعلى النموذج نفسه مع رسالة الخطأ إن كان المخرج غير صالح،
 * ثم يرمي AIError ليلجأ المستدعي إلى البديل.
 */
export async function callJSON<T>(
  task: string,
  prompt: Prompt,
  schema: z.ZodType<T>,
  // التفكير المنخفض يكفي لمهام الصياغة ويخفض الزمن من ~9 ثوانٍ إلى ~3 (قِيس على gemini-3.5-flash)
  opts: { temperature?: number; thinkingLevel?: ThinkingLevel; timeoutMs?: number; before?: () => Promise<void> } = {},
): Promise<T> {
  const ai = getClient();
  let model = process.env.GEMINI_MODEL!;
  const responseJsonSchema = forGemini(z.toJSONSchema(schema, { target: "draft-7", io: "output" }));

  let feedback = "";
  let lastKind: AIError["kind"] = "api";
  for (let attempt = 1; attempt <= 2; attempt++) {
    await opts.before?.(); // حد مدرسة العرض: يرمي AIError قبل الإرسال
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? TIMEOUT_MS);
    try {
      const res = await ai.models.generateContent({
        model,
        contents: prompt.user + feedback,
        config: {
          systemInstruction: prompt.system,
          responseMimeType: "application/json",
          responseJsonSchema,
          temperature: opts.temperature ?? 0.35,
          thinkingConfig: { thinkingLevel: opts.thinkingLevel ?? ThinkingLevel.LOW },
          abortSignal: controller.signal,
        },
      });
      let json: unknown;
      try {
        json = JSON.parse(res.text ?? "");
      } catch {
        lastKind = "invalid_output";
        logFailure(task, attempt, lastKind, "response is not valid JSON");
        feedback = "\n\nتنبيه: مخرجك السابق لم يكن JSON صالحًا. أعد JSON صالحًا فقط حسب المخطط.";
        continue;
      }
      const parsed = schema.safeParse(json);
      if (parsed.success) return parsed.data;
      lastKind = "invalid_output";
      const issues = parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.message}`).join("؛ ");
      logFailure(task, attempt, lastKind, issues);
      feedback = `\n\nتنبيه: مخرجك السابق خالف المخطط (${issues}). أصلح ذلك وأعد JSON صالحًا فقط.`;
    } catch (err) {
      lastKind = controller.signal.aborted ? "timeout" : "api";
      logFailure(task, attempt, lastKind, err);
      if (isServiceFailure(err)) model = fallbackModel();
    } finally {
      clearTimeout(timer);
    }
  }
  throw new AIError(`${task} failed after retry`, lastKind);
}

export type ChatTurn = { role: "user" | "model"; text: string };

/**
 * بث نصي من Gemini (للمساعد). إن فشل النموذج الأول قبل وصول أي جزء (حصة أو ازدحام أو مهلة) يعيد مرة على الاحتياطي،
 * ثم يرمي AIError. إن انقطع بعد بدء البث يتوقف بهدوء ويُبقي ما وصل.
 */
export async function* streamText(
  task: string,
  system: string,
  turns: ChatTurn[],
  opts: { temperature?: number; thinkingLevel?: ThinkingLevel; before?: () => Promise<void> } = {},
): AsyncGenerator<string> {
  const ai = getClient();
  let model = process.env.GEMINI_MODEL!;
  for (let attempt = 1; ; attempt++) {
    await opts.before?.();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let started = false;
    try {
      const stream = await ai.models.generateContentStream({
        model,
        contents: turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
        config: {
          systemInstruction: system,
          temperature: opts.temperature ?? 0.4,
          thinkingConfig: { thinkingLevel: opts.thinkingLevel ?? ThinkingLevel.LOW },
          abortSignal: controller.signal,
        },
      });
      for await (const chunk of stream) {
        const text = chunk.text;
        if (text) {
          if (!started) clearTimeout(timer); // المهلة لأول جزء فقط؛ بعدها نترك البث يكتمل
          started = true;
          yield text;
        }
      }
      if (!started) throw new AIError(`${task} returned empty`, "invalid_output");
      return;
    } catch (err) {
      if (err instanceof AIError) throw err;
      const kind = controller.signal.aborted ? "timeout" : "api";
      logFailure(task, attempt, kind, err);
      if (started) return;
      if (attempt > 1 || !isServiceFailure(err)) throw new AIError(`${task} stream failed`, kind);
      model = fallbackModel();
    } finally {
      clearTimeout(timer);
    }
  }
}
