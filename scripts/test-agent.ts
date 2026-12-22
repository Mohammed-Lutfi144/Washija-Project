import assert from "node:assert/strict";
import { SkillObservation, independence } from "../lib/contracts/agent";
import { school, home } from "../lib/agent/demo-data";

assert.equal(independence(school), 90);
assert.equal(independence(home), 30);
assert.equal(home.opportunities - home.independent - home.prompted, 2);
for (const change of [
  { independent: -1 }, { prompted: 2 }, { opportunities: 9.5 }, { environment: "other" },
  { status: "unobserved" }, { promptType: null }, { promptType: "communication_card" },
]) assert(!SkillObservation.safeParse({ ...school, ...change }).success);

for (const status of ["unobserved", "no_opportunity"]) {
  const empty = SkillObservation.parse({ ...home, status, opportunities: 0, independent: 0, prompted: 0, promptType: null });
  assert.equal(independence(empty), null);
  assert(!SkillObservation.safeParse({ ...empty, status: "observed" }).success);
}
console.log("Agent contracts passed");
