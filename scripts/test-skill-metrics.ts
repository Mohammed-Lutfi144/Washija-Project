// npx tsx scripts/test-skill-metrics.ts
import assert from "node:assert/strict";
import { forecast, measure, toTotals, weekEnding, type TotalsRow } from "../lib/skills/metrics";

const row = (environment: "school" | "home", independent: number, opportunities = 10, days = 5): TotalsRow =>
  // نص كما قد يعيده numeric
  ({ environment, opportunities: String(opportunities), independent: String(independent), prompted: "0", days, simulated: false });
const period = { from: "2026-12-17", to: "2026-12-23" };
const m = (...rows: TotalsRow[]) => measure(period, toTotals(rows));

const base = m(row("school", 9), row("home", 3));
assert.deepEqual([base.gap.school, base.gap.home, base.gap.points, base.gap.direction, base.enough], [90, 30, 60, "school", true]);
const flipped = m(row("school", 3), row("home", 9));
assert.deepEqual([flipped.gap.points, flipped.gap.direction], [-60, "home"]);
const missing = m(row("school", 9));
assert.deepEqual([missing.gap.home, missing.gap.points, missing.gap.available, missing.enough], [null, null, false, false]);
// قياس فعلي قيمته صفر يبقى صفرًا
assert.equal(m(row("school", 9), row("home", 0)).gap.home, 0);
// الحدود: 5 فرص في 3 أيام
assert.equal(m(row("school", 4, 5, 3), row("home", 1, 5, 3)).enough, true);
assert.equal(m(row("school", 4, 4, 3), row("home", 1, 5, 3)).enough, false);
assert.equal(m(row("school", 4, 5, 2), row("home", 1, 5, 3)).enough, false);
assert.deepEqual(weekEnding("2026-12-23"), period);
assert.equal(weekEnding("2026-12-23", "2026-12-20").from, "2026-12-20");
assert.equal(weekEnding("2026-12-23", "2026-12-01").from, "2026-12-17");
const similar = m(row("school", 9), row("home", 4));
assert.deepEqual(forecast(similar, base, false).map(f => f.expectedRate), [90, 35]);
assert.deepEqual(forecast(similar, base, true), []);
assert.deepEqual(forecast(m(row("school", 9), row("home", 7)), base, false), []);
assert.deepEqual(forecast(missing, base, false), []);
console.log("Skill metrics passed");
