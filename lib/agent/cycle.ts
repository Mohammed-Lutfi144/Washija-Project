import "server-only";
import { FunctionCallingConfigMode, GoogleGenAI, ThinkingLevel, type Content, type GenerateContentParameters } from "@google/genai";
import { z } from "zod";
import { forGemini } from "../ai/gemini";
import type { ObservationEnvironment } from "../contracts/agent";
import type { Measure } from "../skills/metrics";
import { allowedChanges, ANSWERS, CHANGES, ENV_LABEL, planProblem, questionProblem, type Answer, type Change, type PreviousTrial } from "./rules";

export type Generate = (request: GenerateContentParameters) => Promise<Content | undefined>;
export type ToolLog = { name: string; result: string };
export type Source = { title: string; source_name: string | null; source_url: string | null };
export type CycleInput = {
  skillName: string;
  evidence: Measure;
  answer: Answer | null;
  previous: PreviousTrial | null;
  search: (query: string) => Promise<(Source & { content: string })[]>;
};
export type CycleResult = { tools: ToolLog[] } & (
  | { kind: "question"; question: string }
  | { kind: "plan"; environment: ObservationEnvironment; change: Change; hypothesis: string; action: string; knowledge: Source[] }
);

/** البيئة الأضعف هي مكان التجربة. */
export const targetEnvironment = (m: Measure): ObservationEnvironment => (m.gap.direction === "home" ? "school" : "home");

const Ask = z.strictObject({ question: z.string().trim() });
const Search = z.strictObject({ query: z.string().trim().min(3).max(120) });
const MAX_TURNS = 4;

const SYSTEM = `أنت مساعد تربوي يدعم معلمًا وأسرة في تعميم مهارة بين المدرسة والبيت. استدعِ أداة واحدة في كل خطوة.
الخادم حسب القياس وتحقق منه، فلا تعد الحساب ولا تكتب أرقامًا. لا تجزم بسبب، ولا تشخّص، ولا تلُم الأسرة.
لا تقترح تأخير المساعدة عن الطفل أو افتعال مواقف ضاغطة. اكتب بعربية فصيحة بسيطة، ولا تذكر أي اسم.`;

/** دورة قصيرة: يختار النموذج الأداة، ويتحقق الخادم من كل مخرج قبل قبوله. لا تُرسل أسماء أو نصوص ملاحظات. */
export async function runCycle(input: CycleInput, model: string, generate: Generate): Promise<CycleResult> {
  const { evidence, answer, previous } = input;
  if (!evidence.enough || evidence.gap.points === null) throw new Error("Insufficient evidence");
  const environment = targetEnvironment(evidence);
  const allowed = answer ? allowedChanges(answer, environment, previous) : [];
  const tools: ToolLog[] = [];
  const knowledge: Source[] = [];

  const Draft = z.strictObject({ change: z.enum(allowed.length ? allowed as [Change, ...Change[]] : ["help_card"]), hypothesis: z.string().trim(), action: z.string().trim() });
  const contents: Content[] = [{ role: "user", parts: [{ text: [
    `المهارة: ${input.skillName}.`,
    `القياس المتحقق منه: ${JSON.stringify({ school: evidence.totals.school, home: evidence.totals.home, gap: evidence.gap })}`,
    previous && `تجربة سابقة: ${CHANGES[previous.change]} في ${ENV_LABEL[previous.environment]}، والنتيجة: ${
      previous.status === "rejected" ? "رُفضت" : previous.verdict === "sustain" ? "تحسّن الأداء ونصحنا بالتثبيت" : "تحتاج مراجعة"}.`,
    answer
      ? `سألنا الأسرة عن مكان اللعب في البيت فأجابت: «${ANSWERS[answer]}». أعدّ مسودة لتجربة واحدة في ${ENV_LABEL[environment]} لمدة أسبوع. يمكنك البحث في المعرفة أولًا. التغييرات المسموحة: ${
        allowed.map(c => `${c} (${CHANGES[c]})`).join("، ")}. الفرضية احتمال يبدأ بـ«قد»، والإجراء خطوة عملية واحدة واضحة.`
      : `لا نعرف بعد ظروف مكان اللعب في البيت. اسأل الأسرة سؤالًا واحدًا قصيرًا عن حال المكان أثناء اللعب، في جملة واحدة تنتهي بعلامة استفهام واحدة. ستظهر تحته أزرار الإجابة (${Object.values(ANSWERS).join("، ")}) فلا تعدّدها في السؤال. يمكنك البحث في المعرفة أولًا إن احتجت.`,
  ].filter(Boolean).join("\n") }] }];

  let searched = false;
  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const declare = (name: string, description: string, schema: z.ZodType) =>
      ({ name, description, parametersJsonSchema: forGemini(z.toJSONSchema(schema)) });
    const functionDeclarations = [
      ...(searched ? [] : [declare("search_knowledge", "البحث في قاعدة معرفة وشيجة التربوية", Search)]),
      answer ? declare("draft_plan", "إعداد مسودة تجربة يراجعها المعلم", Draft) : declare("ask_family", "توجيه سؤال واحد للأسرة", Ask),
    ];
    const reply = await generate({ model, contents, config: {
      systemInstruction: SYSTEM, tools: [{ functionDeclarations }],
      toolConfig: { functionCallingConfig: { mode: FunctionCallingConfigMode.ANY } },
    } });
    const calls = reply?.parts?.filter(p => p.functionCall) ?? [];
    if (!reply || calls.length === 0) throw new Error("No tool call");
    contents.push(reply);

    const responses: Content["parts"] = [];
    for (const { functionCall: call } of calls) {
      let problem = "أداة غير متاحة";
      let result: unknown = null;
      if (call?.name === "search_knowledge" && !searched) {
        const args = Search.safeParse(call.args);
        if (args.success) {
          searched = true;
          const hits = await input.search(args.data.query);
          knowledge.push(...hits.map(({ title, source_name, source_url }) => ({ title, source_name, source_url })));
          tools.push({ name: "search_knowledge", result: hits.length ? `${hits.length} مقاطع` : "لا نتائج" });
          result = hits.map(h => ({ title: h.title, content: h.content.slice(0, 700) }));
        } else problem = "عبارة بحث غير صالحة";
      } else if (call?.name === "ask_family" && !answer) {
        const args = Ask.safeParse(call.args);
        const issue = args.success ? questionProblem(args.data.question) : "سؤال غير صالح";
        if (args.success && !issue) {
          tools.push({ name: "ask_family", result: "سؤال واحد للأسرة" });
          return { kind: "question", question: args.data.question, tools };
        }
        problem = issue!;
      } else if (call?.name === "draft_plan" && answer) {
        const args = Draft.safeParse(call.args);
        const issue = args.success ? planProblem(args.data, allowed) : "التغيير أو النص غير صالح. المسموح: " + allowed.join(", ");
        if (args.success && !issue) {
          tools.push({ name: "draft_plan", result: CHANGES[args.data.change] });
          return { kind: "plan", environment, ...args.data, knowledge, tools };
        }
        problem = issue!;
      }
      if (result === null) tools.push({ name: "rejected_output", result: problem });
      responses.push({ functionResponse: { name: call?.name ?? "unknown", id: call?.id, response: result === null ? { error: problem } : { result } } });
    }
    contents.push({ role: "user", parts: responses });
  }
  throw new Error("No valid result");
}

/** محاكاة صريحة تمر بالتحقق نفسه. تُحفظ بمصدر mock وتظهر بشارة. */
export function mockGenerate(answer: Answer | null, allowed: Change[]): Generate {
  const call = (name: string, args: Record<string, unknown>): Content => ({ role: "model", parts: [{ functionCall: { name, args } }] });
  const drafts: Record<Change, [string, string]> = {
    reduce_noise: ["قد يسهل عليه أن يبادر بالطلب عندما ينخفض صوت التلفاز أثناء اللعب.", "أطفئوا التلفاز أو اخفضوا صوته قبل بدء اللعب، وقدّموا المساعدة كالمعتاد متى احتاجها."],
    help_card: ["قد يذكّره وجود وسيلة الطلب أمامه بأن يبادر أثناء اللعب.", "ضعوا بطاقة المساعدة أو وسيلة التواصل المعتادة بجانب اللعبة قبل البدء، واقبلوا أي طريقة يطلب بها."],
    same_activity: ["قد يساعده اللعب المألوف على استخدام ما تعلمه في المكان الآخر.", "استخدموا اللعبة نفسها في المكانين خلال هذا الأسبوع، وقدّموا المساعدة كالمعتاد."],
  };
  let step = 0;
  return async () => {
    if (!answer) return call("ask_family", { question: "كيف يكون المكان عادةً أثناء اللعب في البيت؟" });
    if (step++ === 0) return call("search_knowledge", { query: "طلب المساعدة أثناء اللعب" });
    const [hypothesis, action] = drafts[allowed[0]];
    return call("draft_plan", { change: allowed[0], hypothesis, action });
  };
}

/** اتصال Gemini الفعلي. المهلة لكل طلب، مع إعادة واحدة عند خطأ الخدمة. */
export function liveGenerate(): { model: string; generate: Generate } {
  const { GEMINI_API_KEY: apiKey, GEMINI_MODEL: model } = process.env;
  if (!apiKey || !model) throw new Error("Missing Gemini configuration");
  const ai = new GoogleGenAI({ apiKey, httpOptions: { timeout: 45_000, retryOptions: { attempts: 1 } } });
  let retried = false;
  return { model, generate: async request => {
    const send = () => ai.models.generateContent({ ...request, config: {
      ...request.config, thinkingConfig: /gemini-3/.test(model) ? { thinkingLevel: ThinkingLevel.LOW } : undefined,
    } });
    const res = await send().catch(error => {
      // ازدحام الخدمة عابر غالبًا. الطلب بلا أثر جانبي، فتكفي إعادة واحدة في الدورة.
      if (retried || !(error?.status >= 500)) throw error;
      retried = true;
      return send();
    });
    return res.candidates?.[0]?.content;
  } };
}
