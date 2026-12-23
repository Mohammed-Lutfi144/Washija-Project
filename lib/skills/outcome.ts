import { MIN_GAP } from "../agent/rules";
import type { ObservationEnvironment } from "../contracts/agent";
import type { Measure } from "./metrics";

export type OutcomeReason = "target_rose" | "other_dropped" | "other_dropped_target_rose" | "no_clear_rise";
export type Outcome = { verdict: "sustain" | "review"; reason: OutcomeReason; environment: ObservationEnvironment; before: Measure; after: Measure; simulated: boolean };

/** يقارن كل بيئة على حدة. انخفاض الفارق وحده ليس تحسنًا، ولا نجزم بسبب التغير. */
export function evaluate(before: Measure, after: Measure, environment: ObservationEnvironment): Outcome | null {
  if (!before.enough || !after.enough) return null;
  const other = environment === "home" ? "school" : "home";
  const rose = after.gap[environment]! - before.gap[environment]! >= MIN_GAP;
  const dropped = after.gap[other]! - before.gap[other]! <= -MIN_GAP;
  const reason: OutcomeReason = dropped ? (rose ? "other_dropped_target_rose" : "other_dropped") : rose ? "target_rose" : "no_clear_rise";
  return { verdict: reason === "target_rose" ? "sustain" : "review", reason, environment, before, after, simulated: before.totals.simulated || after.totals.simulated };
}
