import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { z } from "zod";
import { fallbackModel } from "../ai/fallback-model";
import { forGemini } from "../ai/gemini";
import type { Answer, Change } from "./rules";
import { fallbackPlan, fallbackQuestion, type Bi } from "./rules";

export type ModelRequest = { system: string; prompt: string; schema: z.ZodType; hint: { kind: "ask"; when: Bi } | { kind: "propose"; when: Bi; answer: Answer; allowed: Change[] };
  /** المحاولة السابقة فشلت من جهة الخدمة (ازدحام أو حصة أو مهلة): استخدم النموذج الاحتياطي. */
  backup?: boolean };
export type ModelReply = { text: string; promptTokens: number | null; outputTokens: number | null };
export type Model = { source: "gemini" | "mock"; hasBackup?: boolean; call: (request: ModelRequest, signal: AbortSignal) => Promise<ModelReply> };

/** تقدير تقريبي عند غياب عدّاد الخدمة. */
export const roughTokens = (text: string) => Math.ceil(text.length / 3);

/** قناة Gemini: مخرج منظم واحد، وأقل تفكير، ولا إعادة داخلية (النواة تدير المهلة والإعادة). */
/** askModel: نموذج أخف اختياري لصياغة السؤال وحدها (GEMINI_MODEL_ASK). */
/** backupModel: عند 503 أو نفاد حصة الأول. لكل نموذج حصة وسعة مستقلتان، فالإعادة على النموذج نفسه قليلة الجدوى. */
export function geminiModel(apiKey: string, planModel: string, askModel = process.env.GEMINI_MODEL_ASK || planModel, backupModel = fallbackModel()): Model {
  const ai = new GoogleGenAI({ apiKey, httpOptions: { retryOptions: { attempts: 1 } } });
  return { source: "gemini", hasBackup: true, call: async (request, abortSignal) => {
    const model = request.backup ? backupModel : request.hint.kind === "ask" ? askModel : planModel;
    const res = await ai.models.generateContent({
      model, contents: request.prompt,
      config: {
        systemInstruction: request.system, responseMimeType: "application/json", responseJsonSchema: forGemini(z.toJSONSchema(request.schema)),
        temperature: 0.3, maxOutputTokens: 1500, abortSignal,
        thinkingConfig: /gemini-3/.test(model) ? { thinkingLevel: ThinkingLevel.MINIMAL } : undefined,
      },
    });
    return { text: res.text ?? "", promptTokens: res.usageMetadata?.promptTokenCount ?? null, outputTokens: res.usageMetadata?.candidatesTokenCount ?? null };
  } };
}

/** نموذج محاكاة للاختبار والعرض المحلي. يمر بالتحقق نفسه، ويُحفظ مصدره mock. */
export function mockModel(delayMs = 0): Model {
  return { source: "mock", call: async (request, signal) => {
    if (delayMs) await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, delayMs);
      signal.addEventListener("abort", () => { clearTimeout(timer); reject(signal.reason); }, { once: true });
    });
    const h = request.hint;
    let out: Record<string, unknown>;
    if (h.kind === "ask") { const q = fallbackQuestion(h.when); out = { decision: "ask_family", question_ar: q.ar, question_en: q.en }; }
    else {
      const { hypothesis, action } = fallbackPlan(h.allowed[0], h.when);
      out = { decision: "propose_plan", change: h.allowed[0], hypothesis_ar: hypothesis.ar, hypothesis_en: hypothesis.en, action_ar: action.ar, action_en: action.en };
    }
    const text = JSON.stringify(out);
    return { text, promptTokens: roughTokens(request.system + request.prompt), outputTokens: roughTokens(text) };
  } };
}
