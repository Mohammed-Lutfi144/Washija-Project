import assert from "node:assert/strict";
import { runDemo, runLiveDemo } from "../lib/agent/runner";
import { calculate_generalization_gap as gap, toolName } from "../lib/agent/tools/gap";

const school = { opportunities: 10, independent: 9, prompted: 1 };
const home = { opportunities: 10, independent: 3, prompted: 5 };
const args = { school, home };
const expected = { school: 90, home: 30, points: 60, direction: "school", available: true };
const first = { role: "model", parts: [{ functionCall: { name: toolName, args } }] };
const answer = {
  school: 90, home: 30, points: 60,
  interpretation: "يبادر سامي بطلب المساعدة في المدرسة أكثر من المنزل.",
  question: "متى يبادر سامي بطلب المساعدة أثناء اللعب في المنزل؟",
};

async function mock() {
  assert.deepEqual(gap(args), expected);
  assert.equal(gap({ school: home, home: school }).points, -60);
  assert.equal(gap({ school, home: school }).direction, "equal");
  assert.equal(gap({ school: null, home: null }).available, false);
  assert.equal(gap({ school, home: { opportunities: 0, independent: 0, prompted: 0 } }).points, null);
  assert.throws(() => gap({ school, home: { ...home, prompted: 9 } }));
  process.env.ENABLE_SKILL_AGENT = "false";
  await assert.rejects(runDemo("mock", async () => first), /disabled/);
  process.env.ENABLE_SKILL_AGENT = "true";
  await assert.rejects(runDemo("mock", async () => { throw new Error("offline"); }), /offline/);
  await assert.rejects(runDemo("mock", async () => ({ parts: [{ functionCall: { name: "other", args } }] })));
  await assert.rejects(runDemo("mock", async () => ({ parts: [...first.parts, ...first.parts] })));
  await assert.rejects(runDemo("mock", async () => ({ parts: [{ functionCall: { name: toolName, args: { home, school: home } } }] })), /Changed/);
  async function simulate(changes: Partial<typeof answer> = {}) {
    let calls = 0;
    const result = await runDemo("mock", async request => {
      if (++calls === 1) return first;
      assert.equal(calls, 2);
      assert(Array.isArray(request.contents));
      const response = request.contents[2];
      assert(typeof response === "object" && "parts" in response);
      assert.deepEqual(response.parts?.[0].functionResponse?.response?.result, expected);
      return { parts: [{ text: JSON.stringify({ ...answer, ...changes }) }] };
    });
    assert.equal(calls, 2);
    return result;
  }
  await assert.rejects(simulate({ points: 59 }), /Inconsistent/);
  await assert.rejects(simulate({ school: 30, home: 90 }), /Inconsistent/);
  await assert.rejects(simulate({ interpretation: "يبادر سامي بطلب المساعدة في المنزل أكثر من المدرسة." }), /Inconsistent/);
  await assert.rejects(simulate({ question: "هل بلغت الاستقلالية ٥٠٪؟" }));
  return simulate();
}

const live = process.argv.includes("--live");
(live ? runLiveDemo(step => console.log("Requesting Gemini " + step)) : mock()).then(result => {
  assert.deepEqual(result.gap, expected);
  console.log(live ? "LIVE" : "MOCK", result);
})
  .catch(error => {
    // Never log SDK error bodies or URLs, which can contain credentials.
    const status = Number.isInteger(error?.status) ? "HTTP " + error.status : "connection or validation";
    console.error(live ? "Live Gemini check failed (" + status + ")." : error);
    process.exitCode = 1;
  });
