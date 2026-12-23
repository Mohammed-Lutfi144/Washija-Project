// زمن النواة مع نموذج بطيء مصطنع: node --conditions=react-server --import tsx scripts/bench-agent.ts [ms لكل استدعاء]
import { runAgent, type Memory } from "../lib/agent/core";
import { mockModel } from "../lib/agent/model";
import { m } from "../evals/skill-agent/scenarios";

const delay = Number(process.argv[2] ?? 4000), db = 60; // زمن قاعدة مفترض
const slow = <T,>(v: T) => new Promise<T>(r => setTimeout(() => r(v), db));
const run = (trigger: "observation" | "family_answer", question: Memory["question"]) => runAgent(trigger, {
  readTotals: () => slow(m(9, 3)), loadMemory: () => slow({ openPlan: null, question, past: [] }), search: () => slow([]), model: mockModel(delay), skill: { skill_key: "help", name: "", definition: "" }, goal: 80, names: [],
});
Promise.all([run("observation", null), run("family_answer", { status: "answered", answer: "quiet", note: null, evidence: m(9, 3) })]).then(rs => {
  for (const r of rs) console.log(JSON.stringify({ decision: r.decision.kind, ...r.metrics }));
});
