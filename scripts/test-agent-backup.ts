/**
 * النموذج الاحتياطي في نواة الوكيل، دون شبكة: ازدحام أو حصة أو مهلة ينتقل إليه، وخطأ الطلب لا يُعاد.
 * node --conditions=react-server --import tsx scripts/test-agent-backup.ts
 */
import assert from "node:assert/strict";
import { runAgent } from "../lib/agent/core";
import { mockModel, type Model } from "../lib/agent/model";
import { m } from "../evals/skill-agent/scenarios";

async function run(first: number | "hang" | "bad", hasBackup = true, backupFailures = 0, stuck = false) {
  const used: boolean[] = [];
  const model: Model = { source: "gemini", hasBackup, call: (r, signal) => {
    used.push(!!r.backup);
    if (r.backup && stuck) return new Promise<never>(() => {});
    if (r.backup && backupFailures-- > 0) return Promise.reject(Object.assign(new Error("x"), { status: 503 }));
    if (r.backup) return mockModel().call(r, signal);
    if (first === "hang") return new Promise<never>(() => {});
    if (first === "bad") return used.length > 1 ? mockModel().call(r, signal) : Promise.resolve({ text: "{}", promptTokens: 1, outputTokens: 1 });
    return Promise.reject(Object.assign(new Error("x"), { status: first }));
  } };
  const r = await runAgent("observation", { readTotals: async () => m(9, 3), loadMemory: async () => ({ openPlan: null, question: null, past: [] }), search: async () => [], model, skill: { skill_key: "help", name: "", definition: "" }, goal: 80, names: [] });
  return { used, source: r.source, ms: r.metrics.total_ms };
}
async function main() {
  const [busy, quota, badRequest, rejected, noBackup, hang, bothOnce, bothDown, allHang] = await Promise.all([run(503), run(429), run(400), run("bad"), run(429, false), run("hang"), run(503, true, 1), run(503, true, 9), run("hang", true, 0, true)]);
  assert.deepEqual([busy.used, busy.source], [[false, true], "gemini"]);
  assert.deepEqual([quota.used, quota.source], [[false, true], "gemini"]);
  assert.deepEqual([badRequest.used, badRequest.source], [[false], "fallback"]);
  assert.deepEqual([rejected.used, rejected.source], [[false, false], "gemini"]); // رفض التحقق يُصحَّح على النموذج نفسه
  assert.deepEqual([noBackup.used, noBackup.source], [[false], "fallback"]);
  assert.deepEqual([hang.used, hang.source], [[false, true], "gemini"]);
  assert.deepEqual([bothOnce.used, bothOnce.source], [[false, true, true], "gemini"]); // الاحتياطي مزدحم مرة
  assert.deepEqual([bothDown.used, bothDown.source], [[false, true, true], "fallback"]); // ثلاث محاولات ثم القواعد
  assert(hang.ms < 6_000);
  assert.equal(allHang.source, "fallback");
  assert(allHang.ms < 10_500, "step ceiling " + allHang.ms);
  console.log("Backup model passed");
}
main().catch(e => { console.error(e); process.exit(1); });
