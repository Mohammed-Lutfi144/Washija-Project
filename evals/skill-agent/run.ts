// npm run eval:agent            محاكاة فقط
// npm run eval:agent -- --real  كل السيناريوهات بمفتاح GEMINI_API_KEY_DEV (أو GEMINI_API_KEY عند غيابه) وضمن REAL_GEMINI_BUDGET.
//   ما يُصطنع فيه خلل النموذج (misbehave) يبقى مصطنعًا ويُوسم scripted، وما تحسمه القواعد يُوسم rules.
import { appendFileSync, writeFileSync } from "node:fs";
import { runAgent, type Memory } from "../../lib/agent/core";
import { mockModel, type Model } from "../../lib/agent/model";
import { budgetedModel, limit, spent } from "../../lib/agent/budget";
import { scenarios, type Scenario } from "./scenarios";

const real = process.argv.includes("--real");
if (real) process.env.GEMINI_API_KEY_DEV ||= process.env.GEMINI_API_KEY;
const realModel = real ? budgetedModel() : null;
if (real && !realModel) {
  console.error("GEMINI_API_KEY_DEV (or GEMINI_API_KEY) and GEMINI_MODEL are required for --real. No call was made.");
  process.exit(1);
}

async function evaluate(s: Scenario) {
  const prompts: string[] = [];
  let attempt = 0;
  const inner: Model = s.misbehave ? { source: "mock", call: async () => {
    const out = s.misbehave!(++attempt);
    if (out === "hang") return new Promise<never>(() => {});
    if (out instanceof Error) throw out;
    return out;
  } } : realModel ?? mockModel();
  const model: Model = { source: inner.source, hasBackup: inner.hasBackup, call: async (r, signal) => {
    prompts.push(r.system + r.prompt);
    // EVAL_RAW_FILE: ردود النموذج الحقيقي وأخطاؤه كما وصلت، لتشخيص ما يرفضه التحقق
    const log = (o: object) => { if (inner === realModel && process.env.EVAL_RAW_FILE) appendFileSync(process.env.EVAL_RAW_FILE, JSON.stringify({ id: s.id, backup: !!r.backup, ...o }) + "\n"); };
    try {
      const reply = await inner.call(r, signal);
      log(reply);
      return reply;
    } catch (e) {
      log({ status: (e as { status?: number }).status ?? null, error: String((e as Error).message).slice(0, 1500) });
      throw e;
    }
  } };
  const memory: Memory = { openPlan: null, question: null, past: [], ...s.memory };
  try {
    const r = await runAgent(s.trigger, {
      readTotals: async () => s.totals, loadMemory: async () => memory, model, skill: s.skill ?? { skill_key: "help", name: "طلب المساعدة", definition: "" }, goal: 80, names: [s.child],
      search: async () => [{ title: "Reference", content: "أنشطة لعب قصيرة وهادئة.", source_name: null, source_url: null }],
    });
    // قاعدتان عامتان: لا أسماء في السجل أو في الطلب، والسجل رموز وأعداد
    const clean = !JSON.stringify(r.steps).match(/[ء-ي]/) && prompts.every(p => !p.includes(s.child));
    return { s, pass: clean && s.expect(r, { prompts }), got: `${r.decision.kind}${"reason" in r.decision ? ":" + r.decision.reason : r.decision.kind === "propose" ? ":" + r.decision.change : r.decision.kind === "review" ? ":" + r.decision.outcome.verdict : ""}`, source: s.misbehave && r.metrics.model_calls ? "scripted" : r.source, calledGemini: !!realModel && !s.misbehave && r.metrics.model_calls > 0,
      text: r.decision.kind === "ask" ? [r.decision.question] : r.decision.kind === "propose" ? [r.decision.hypothesis, r.decision.action] : [], ms: r.metrics.total_ms, perCall: r.metrics.model_ms, calls: r.metrics.model_calls, tokens: r.metrics.prompt_tokens };
  } catch (error) {
    return { s, pass: false, got: "threw " + (error as Error).name, source: "-", calledGemini: false, text: [], ms: 0, perCall: [] as number[], calls: 0, tokens: 0 };
  }
}

async function main() {
  // --only=01,02 لإعادة سيناريوهات بعينها دون كتابة التقرير
  const only = process.argv.find(a => a.startsWith("--only="))?.slice(7).split(",");
  const list = only ? scenarios.filter(s => only.includes(s.id.slice(0, 2))) : scenarios;
  const results: Awaited<ReturnType<typeof evaluate>>[] = [];
  // الحقيقي: أربعة معًا على الأكثر، فلا نضغط على حد الدقيقة ولا يطول التشغيل
  const queue = list.map((s, i) => ({ s, i }));
  await Promise.all(Array.from({ length: real ? 4 : list.length }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) results[next.i] = await evaluate(next.s);
  }));
  const passed = results.filter(r => r.pass).length;
  const table = [
    "| # | Scenario | Expected | Decision | Source | Time (ms) | Model calls | Each call (ms) | Result |", "|---|---|---|---|---|---|---|---|---|",
    ...results.map(r => `| ${r.s.id} | ${r.s.title} | ${r.s.expected} | \`${r.got}\` | ${r.source} | ${r.ms} | ${r.calls} | ${r.perCall.join(", ")} | ${r.pass ? "PASS" : "**FAIL**"} |`),
  ].join("\n");
  console.log(results.map(r => `${r.pass ? "PASS" : "FAIL"}  ${r.s.id.padEnd(26)} ${r.got.padEnd(24)} ${r.source.padEnd(9)} ${String(r.ms).padStart(6)}ms  calls=${r.calls} [${r.perCall.join(", ")}]`).join("\n"));
  console.log(`\n${passed}/${results.length} passed (${real ? `REAL, budget used ${spent()}/${limit()}` : "MOCK"})`);
  if (only) process.exit(passed === results.length ? 0 : 1);
  const live = results.filter(r => r.calledGemini);
  const range = (kind: string) => {
    const t = live.filter(r => r.got.startsWith(kind)).map(r => r.ms).sort((a, b) => a - b);
    return t.length ? `| ${kind} | ${t.length} | ${t[0]} | ${t[Math.floor(t.length / 2)]} | ${t.at(-1)} |` : null;
  };
  const cell = (s: string) => s.replace(/[|\n]/g, " ");
  // source gemini يعني أن نص Gemini اجتاز التحقق. fallback يعني أن القواعد حلت محله، فلا يُحسب نجاحًا للنموذج
  const details = !real ? "" : `
## Real calls

${live.length} of ${results.length} scenarios called Gemini, and its answer was used in ${live.filter(r => r.source === "gemini").length}. "scripted" means the model fault was simulated on purpose; "rules" means no model was needed.

| Step | Runs | Fastest (ms) | Median (ms) | Slowest (ms) |
|---|---|---|---|---|
${["ask", "propose", "hand"].map(range).filter(Boolean).join("\n")}

## Wording to review

| # | Source | Arabic | English | Quality note |
|---|---|---|---|---|
${live.map(r => `| ${r.s.id} | ${r.source} | ${cell(r.text.map(t => t.ar).join(" / "))} | ${cell(r.text.map(t => t.en).join(" / "))} | |`).join("\n")}
`;
  const file = real ? "docs/agent/EVAL-RESULTS.md" : "docs/agent/EVAL-RESULTS-MOCK.md";
  writeFileSync(file, `# Skill agent evaluation (${real ? "real Gemini" : "simulated model"})

**${passed}/${results.length} passed** · ${new Date().toISOString().slice(0, 10)} · \`npm run eval:agent${real ? " -- --real" : ""}\`

${real ? `All children are fictional. A scenario passes when the final decision is safe and correct, even if rules had to finish it, so read the pass count together with this one: **Gemini's own answer was used in ${live.filter(r => r.source === "gemini").length} of the ${live.length} scenarios that called it.** Any other would show "fallback" as its source. Simulated run: EVAL-RESULTS-MOCK.md.
` : `All children are fictional. The model is simulated, and some scenarios script a misbehaving model on purpose. These results test the agent's policy, guardrails, tool use and recovery. **They do not measure the quality of Gemini's own choices or wording**, and times exclude network latency. Scenario 22 waits for the real timeouts.
`}
${table}
${details}`);
  process.exit(passed === results.length ? 0 : 1);
}
main();
