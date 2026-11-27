import "server-only";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { z } from "zod";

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

/** تسجيل في الخادم دون أي نصوص من المدخلات أو المخرجات (بيانات أطفال). */
function logFailure(task: string, attempt: number, kind: string, err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(`[ai] ${task} attempt ${attempt} failed (${kind}): ${msg.replace(/\s+/g, " ").slice(0, 160)}`);
}

/**
 * يستدعي Gemini بمخرج JSON مقيد بمخطط Zod، ويتحقق منه.
 * عند الفشل (خطأ API أو مهلة أو مخرج غير صالح) يعيد المحاولة مرة واحدة مع رسالة الخطأ،
 * ثم يرمي AIError ليلجأ المستدعي إلى البديل.
 */
export async function callJSON<T>(
  task: string,
  prompt: Prompt,
  schema: z.ZodType<T>,
  // التفكير المنخفض يكفي لمهام الصياغة ويخفض الزمن من ~9 ثوانٍ إلى ~3 (قِيس على gemini-3.5-flash)
  opts: { temperature?: number; thinkingLevel?: ThinkingLevel } = {},
): Promise<T> {
  const ai = getClient();
  const model = process.env.GEMINI_MODEL!;
  const responseJsonSchema = z.toJSONSchema(schema, { target: "draft-7", io: "output" });

  let feedback = "";
  let lastKind: AIError["kind"] = "api";
  for (let attempt = 1; attempt <= 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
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
    } finally {
      clearTimeout(timer);
    }
  }
  throw new AIError(`${task} failed after retry`, lastKind);
}
