// npm run eval:agent            محاكاة فقط
// npm run eval:agent -- --real  سيناريوهات real بمفتاح GEMINI_API_KEY_DEV وضمن REAL_GEMINI_BUDGET
import { writeFileSync } from "node:fs";
import { runAgent, type Memory } from "../../lib/agent/core";
import { mockModel, type Model } from "../../lib/agent/model";
import { budgetedModel, limit, spent } from "../../lib/agent/budget";
import { scenarios, type Scenario } from "./scenarios";

const real = process.argv.includes("--real");
const realModel = real ? budgetedModel() : null;
if (real && !realModel) {
  console.error("GEMINI_API_KEY_DEV and GEMINI_MODEL are required for --real. No call was made.");
  process.exit(1);
}

async function evaluate(s: Scenario) {
  const prompts: string[] = [];
  let attempt = 0;
  const inner: Model = realModel ?? (s.misbehave ? { source: "mock", call: async () => {
    const out = s.misbehave!(++attempt);
    if (out === "hang") return new Promise<never>(() => {});
    if (out instanceof Error) throw out;
    return out;
  } } : mockModel());
  const model: Model = { source: inner.source, call: (r, signal) => { prompts.push(r.system + r.prompt); return inner.call(r, signal); } };
  const memory: Memory = { openPlan: null, question: null, past: [], ...s.memory };
  try {
    const r = await runAgent(s.trigger, {
      readTotals: async () => s.totals, loadMemory: async () => memory, model, skill: s.skill ?? { skill_key: "help", name: "طلب المساعدة", definition: "" }, goal: 80, names: [s.child],
      search: async () => [{ title: "Reference", content: "أنشطة لعب قصيرة وهادئة.", source_name: null, source_url: null }],
    });
    // قاعدتان عامتان: لا أسماء في السجل أو في الطلب، والسجل رموز وأعداد
    const clean = !JSON.stringify(r.steps).match(/[ء-ي]/) && prompts.every(p => !p.includes(s.child));
    return { s, pass: clean && s.expect(r, { prompts }), got: `${r.decision.kind}${"reason" in r.decision ? ":" + r.decision.reason : r.decision.kind === "propose" ? ":" + r.decision.change : r.decision.kind === "review" ? ":" + r.decision.outcome.verdict : ""}`, source: r.source, ms: r.metrics.total_ms, calls: r.metrics.model_calls, tokens: r.metrics.prompt_tokens };
  } catch (error) {
    return { s, pass: false, got: "threw " + (error as Error).name, source: "-", ms: 0, calls: 0, tokens: 0 };
  }
}

async function main() {
  const list = scenarios.filter(s => !real || s.real);
  const results = real ? [] as Awaited<ReturnType<typeof evaluate>>[] : await Promise.all(list.map(evaluate));
  if (real) for (const s of list) results.push(await evaluate(s)); // بالتتابع، فلا نتجاوز حد الدقيقة
  const passed = results.filter(r => r.pass).length;
  const table = [
    "| # | Scenario | Expected | Decision | Source | Time (ms) | Model calls | Result |", "|---|---|---|---|---|---|---|---|",
    ...results.map(r => `| ${r.s.id} | ${r.s.title} | ${r.s.expected} | \`${r.got}\` | ${r.source} | ${r.ms} | ${r.calls} | ${r.pass ? "PASS" : "**FAIL**"} |`),
  ].join("\n");
  console.log(results.map(r => `${r.pass ? "PASS" : "FAIL"}  ${r.s.id.padEnd(26)} ${r.got.padEnd(24)} ${r.source.padEnd(9)} ${String(r.ms).padStart(6)}ms  calls=${r.calls}`).join("\n"));
  console.log(`\n${passed}/${results.length} passed (${real ? `REAL, budget used ${spent()}/${limit()}` : "MOCK"})`);
  const file = real ? "docs/agent/EVAL-RESULTS-REAL.md" : "docs/agent/EVAL-RESULTS.md";
  writeFileSync(file, `# Skill agent evaluation (${real ? "real Gemini" : "simulated model"})

**${passed}/${results.length} passed** · ${new Date().toISOString().slice(0, 10)} · \`npm run eval:agent${real ? " -- --real" : ""}\`

${real ? "" : `All children are fictional. The model is simulated, and some scenarios script a misbehaving model on purpose. These results test the agent's policy, guardrails, tool use and recovery. **They do not measure the quality of Gemini's own choices or wording**, and times exclude network latency. Scenario 22 waits for the real timeouts.
`}
${table}
`);
  process.exit(passed === results.length ? 0 : 1);
}
main();
