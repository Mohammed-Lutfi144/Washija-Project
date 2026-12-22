import "server-only";
import { GoogleGenAI, ThinkingLevel, type Content, type GenerateContentParameters } from "@google/genai";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { forGemini } from "../ai/gemini";
import { home, school } from "./demo-data";
import { skillAgentEnabled } from "./enabled";
import { calculate_generalization_gap, GapInput, toolName } from "./tools/gap";

function counts({ opportunities, independent, prompted }: typeof home) {
  return { opportunities, independent, prompted };
}
const demo = { school: counts(school), home: counts(home) };
const callSchema = z.object({ name: z.literal(toolName), args: GapInput, id: z.string().optional() });
// The model selects the comparison and writes a question. Check both before display.
const comparisons = {
  school: "يبادر سامي بطلب المساعدة في المدرسة أكثر من المنزل.",
  home: "يبادر سامي بطلب المساعدة في المنزل أكثر من المدرسة.",
  equal: "نسبة المبادرة بطلب المساعدة متساوية في المدرسة والمنزل.",
} as const;
const explanation = z.strictObject({
  school: z.number(), home: z.number(), points: z.number(),
  interpretation: z.enum(Object.values(comparisons)),
  question: z.string().trim().min(8).max(300).refine(s =>
    /[ء-ي]/.test(s) && /[؟?]$/.test(s) && !/[\p{N}%٪]/u.test(s)),
});

type Generate = (request: GenerateContentParameters) => Promise<Content | undefined>;

export async function runDemo(model: string, generate: Generate) {
  if (!skillAgentEnabled()) throw new Error("Agent disabled");
  const user: Content = { role: "user", parts: [{ text:
    "قارن استقلالية سامي في طلب المساعدة أثناء اللعب باستدعاء الأداة مرة واحدة بالبيانات الافتراضية كما هي. " + JSON.stringify(demo),
  }] };
  const first = await generate({
    model, contents: [user],
    config: { tools: [{ functionDeclarations: [{
      name: toolName, description: "حساب نسب الاستقلالية والفجوة بالنقاط المئوية بين المدرسة والمنزل",
      parametersJsonSchema: forGemini(z.toJSONSchema(GapInput)),
    }] }] },
  });
  const calls = first?.parts?.filter(p => p.functionCall) ?? [];
  if (!first || calls.length !== 1) throw new Error("Expected one function call");
  const call = callSchema.parse(calls[0].functionCall);
  if (!isDeepStrictEqual(call.args, demo)) throw new Error("Changed demo input");
  const gap = calculate_generalization_gap(call.args);
  const final = await generate({
    model, contents: [user, first, { role: "user", parts: [
      { functionResponse: { name: call.name, id: call.id, response: { result: gap } } },
      { text: "انقل النسب والفارق من نتيجة الأداة واختر التفسير المطابق للاتجاه. اكتب سؤالًا عربيًا قصيرًا للأسرة عن ظروف اللعب التي تساعد سامي على المبادرة، دون أرقام أو افتراض سبب. اختمه بعلامة استفهام." },
    ] }],
    config: { responseMimeType: "application/json", responseJsonSchema: forGemini(z.toJSONSchema(explanation)) },
  });
  const result = explanation.parse(JSON.parse(final?.parts?.filter(p => !p.thought).map(p => p.text).join("") || ""));
  if (result.school !== gap.school || result.home !== gap.home ||
      result.points !== gap.points || gap.direction === "unknown" ||
      result.interpretation !== comparisons[gap.direction]) throw new Error("Inconsistent interpretation");
  return { gap, interpretation: result.interpretation + " " + result.question };
}

export async function runLiveDemo(onStep?: (step: "tool call" | "interpretation") => void) {
  const { GEMINI_API_KEY: apiKey, GEMINI_MODEL: model } = process.env;
  if (!apiKey || !model) throw new Error("Missing Gemini configuration");
  // The standalone proof of concept can wait for capacity without replaying a tool call.
  const ai = new GoogleGenAI({ apiKey, httpOptions: { timeout: 120_000, retryOptions: { attempts: 1 } } });
  return runDemo(model, async request => {
    onStep?.(request.config?.tools ? "tool call" : "interpretation");
    const response = await ai.models.generateContent({
      ...request,
      config: {
        ...request.config,
        thinkingConfig: /gemini-3/.test(model) ? { thinkingLevel: ThinkingLevel.LOW } : undefined,
      },
    });
    return response.candidates?.[0]?.content;
  });
}
