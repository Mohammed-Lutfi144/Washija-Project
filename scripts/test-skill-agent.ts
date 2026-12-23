// node --conditions=react-server --import tsx scripts/test-skill-agent.ts            محاكاة فقط
// node --conditions=react-server --env-file=.env.local --import tsx scripts/test-skill-agent.ts --live   اتصال فعلي بأعداد مصطنعة
import assert from "node:assert/strict";
import { liveGenerate, mockGenerate, runCycle, targetEnvironment, type CycleInput, type Generate } from "../lib/agent/cycle";
import { allowedChanges, planProblem, questionProblem, type Answer } from "../lib/agent/rules";
import { measure, toTotals, type Measure } from "../lib/skills/metrics";
import { evaluate } from "../lib/skills/outcome";

const m = (school: number, home: number, opportunities = 10): Measure => measure({ from: "2026-12-17", to: "2026-12-23" }, toTotals(
  (["school", "home"] as const).map(environment => ({ environment, opportunities, independent: environment === "school" ? school : home, prompted: 0, days: 5, simulated: true }))));
const base = m(9, 3);
const input = (answer: Answer | null, extra: Partial<CycleInput> = {}): CycleInput => ({
  skillName: "طلب المساعدة باستقلالية", evidence: base, answer, previous: null,
  search: async () => [{ title: "الاختلافات الحسية", content: "أطفئوا الأجهزة غير الضرورية.", source_name: null, source_url: null }], ...extra,
});
const run = (answer: Answer | null, extra: Partial<CycleInput> = {}) => {
  const i = input(answer, extra);
  return runCycle(i, "mock", mockGenerate(answer, answer ? allowedChanges(answer, targetEnvironment(i.evidence), i.previous) : []));
};
const scripted = (...calls: [string, Record<string, unknown>][]): Generate => {
  let i = 0;
  return async () => ({ role: "model", parts: [{ functionCall: { name: calls[Math.min(i, calls.length - 1)][0], args: calls[i++]?.[1] ?? {} } }] });
};

async function mock() {
  const q = await run(null);
  assert.equal(q.kind, "question");
  // الأرقام نفسها، والإجابة وحدها تغيّر القرار
  const tv = await run("tv_on"), quiet = await run("quiet");
  assert(tv.kind === "plan" && tv.change === "reduce_noise" && tv.environment === "home");
  assert(quiet.kind === "plan" && quiet.change === "help_card");
  assert(!allowedChanges("quiet", "home", null).includes("reduce_noise"));
  assert(!allowedChanges("tv_on", "school", null).includes("reduce_noise"));
  // نموذج يصر على خفض الصوت رغم الهدوء يُرفض، ثم يُقبل بديله
  const noisy = { change: "reduce_noise", hypothesis: "قد يساعد خفض صوت التلفاز.", action: "اخفضوا صوت التلفاز أثناء اللعب." };
  await assert.rejects(runCycle(input("quiet"), "x", scripted(["draft_plan", noisy])), /No valid result/);
  const sneaky = { ...noisy, change: "help_card" };
  const good = { change: "help_card", hypothesis: "قد تذكّره البطاقة بأن يبادر.", action: "ضعوا بطاقة المساعدة بجانب اللعبة." };
  const fixed = await runCycle(input("quiet"), "x", scripted(["draft_plan", noisy], ["draft_plan", sneaky], ["draft_plan", good]));
  assert(fixed.kind === "plan" && fixed.change === "help_card");
  assert.equal(fixed.tools.filter(t => t.name === "rejected_output").length, 2);
  // لا مسودة قبل إجابة الأسرة، ولا سؤال ثانٍ بعدها
  await assert.rejects(runCycle(input(null), "x", scripted(["draft_plan", good])));
  await assert.rejects(runCycle(input("quiet"), "x", scripted(["ask_family", { question: "كيف المكان؟" }])));
  await assert.rejects(runCycle(input("quiet"), "x", async () => { throw new Error("offline"); }), /offline/);
  await assert.rejects(runCycle(input(null, { evidence: m(3, 1, 4) }), "x", scripted(["ask_family", {}])), /Insufficient/);
  assert(questionProblem("هل النسبة ٥٠٪؟") && questionProblem("كيف المكان؟ وهل هو هادئ؟") && !questionProblem("كيف يكون المكان أثناء اللعب؟"));
  assert(planProblem({ ...good, change: "help_card", action: "حاولوا تأخير المساعدة قليلًا." }, ["help_card"]));
  assert(planProblem({ ...good, change: "help_card", hypothesis: "البطاقة ستحل المشكلة تمامًا." }, ["help_card"]));
  // التجربة السابقة تؤثر في التحليل التالي
  const again = await run("tv_on", { previous: { change: "reduce_noise", environment: "home", status: "completed", verdict: "review" } });
  assert(again.kind === "plan" && again.change !== "reduce_noise");
  const flipped = await run("tv_on", { evidence: m(3, 9) });
  assert(flipped.kind === "plan" && flipped.environment === "school" && flipped.change !== "reduce_noise");

  // الفارق 20 في الحالتين، والتفسير مختلف
  const up = evaluate(base, m(9, 7), "home")!, down = evaluate(base, m(5, 3), "home")!;
  assert.deepEqual([up.after.gap.points, down.after.gap.points], [20, 20]);
  assert.equal(up.verdict, "sustain");
  assert.equal(down.verdict, "review");
  assert.match(down.message, /الصف/);
  assert.equal(evaluate(base, m(9, 3), "home")!.verdict, "review");
  assert.equal(evaluate(base, m(5, 7), "home")!.verdict, "review");
  assert.equal(evaluate(base, m(1, 1, 2), "home"), null);
  console.log("Skill agent passed (MOCK)");
}

async function live() {
  const timed = async (label: string, answer: Answer | null) => {
    const at = Date.now();
    const { model, generate } = liveGenerate();
    const r = await runCycle(input(answer), model, generate);
    console.log("LIVE", label, `${Math.round((Date.now() - at) / 100) / 10}s`, JSON.stringify(r, null, 1));
    return r;
  };
  const [q, tv, quiet] = await Promise.all([timed("question", null), timed("tv_on", "tv_on"), timed("quiet", "quiet")]);
  assert.equal(q.kind, "question");
  assert.equal(tv.kind, "plan");
  assert(quiet.kind === "plan" && quiet.change !== "reduce_noise");
}

(process.argv.includes("--live") ? live() : mock()).catch(error => {
  console.error(process.argv.includes("--live") ? `Live check failed (${Number.isInteger(error?.status) ? "HTTP " + error.status : error?.message?.slice(0, 80)})` : error);
  process.exitCode = 1;
});
