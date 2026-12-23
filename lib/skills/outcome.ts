import { ENV_LABEL, MIN_GAP } from "../agent/rules";
import type { ObservationEnvironment } from "../contracts/agent";
import type { Measure } from "./metrics";

export type Outcome = { verdict: "sustain" | "review"; before: Measure; after: Measure; message: string; simulated: boolean };

/** يقارن كل بيئة على حدة. انخفاض الفارق وحده ليس تحسنًا، ولا نجزم بسبب التغير. */
export function evaluate(before: Measure, after: Measure, environment: ObservationEnvironment): Outcome | null {
  if (!before.enough || !after.enough) return null;
  const other = environment === "home" ? "school" : "home";
  const rise = after.gap[environment]! - before.gap[environment]!;
  const otherChange = after.gap[other]! - before.gap[other]!;
  const place = other === "school" ? "الصف" : "البيت";
  const [verdict, message]: [Outcome["verdict"], string] =
    otherChange <= -MIN_GAP
      ? ["review", `انخفضت الاستقلالية في ${ENV_LABEL[other]}${rise >= MIN_GAP ? " رغم ارتفاعها في " + ENV_LABEL[environment] : ""}. راجعوا ما تغيّر في ${place} قبل أي خطوة جديدة.`]
      : rise >= MIN_GAP
        ? ["sustain", `ارتفعت الاستقلالية في ${ENV_LABEL[environment]} خلال فترة التجربة. نقترح التثبيت والمتابعة، وقد تكون هناك عوامل أخرى أسهمت في ذلك.`]
        : ["review", `لم يظهر ارتفاع واضح في ${ENV_LABEL[environment]}. راجعوا الخطة معًا واختاروا تغييرًا آخر.`];
  return { verdict, before, after, message, simulated: before.totals.simulated || after.totals.simulated };
}
