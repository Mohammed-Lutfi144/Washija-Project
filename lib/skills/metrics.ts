import type { GeneralizationGap, ObservationEnvironment, ProgressForecast } from "../contracts/agent";
import { calculate_generalization_gap } from "../agent/tools/gap";
import { addDaysISO } from "../dates";

/** حدود عرض مقترحة لكل بيئة في الأسبوع. تحتاج مراجعة تربوية قبل الاستخدام الميداني. */
export const MIN_OPPORTUNITIES = 5;
export const MIN_DAYS = 3;
/** أقصى اختلاف (بالنقاط) بين أسبوعين لنعدّهما متشابهين في التقدير. */
const SIMILAR_POINTS = 10;

export type EnvTotals = { opportunities: number; independent: number; prompted: number; days: number };
export type Totals = Record<ObservationEnvironment, EnvTotals> & { simulated: boolean };
export type Period = { from: string; to: string };
export type TotalsRow = {
  environment: ObservationEnvironment;
  opportunities: number | string; independent: number | string; prompted: number | string;
  days: number; simulated: boolean;
};

const none = (): EnvTotals => ({ opportunities: 0, independent: 0, prompted: 0, days: 0 });

export function toTotals(rows: TotalsRow[]): Totals {
  const out: Totals = { school: none(), home: none(), simulated: rows.some(r => r.simulated) };
  for (const r of rows) {
    out[r.environment] = {
      opportunities: Number(r.opportunities), independent: Number(r.independent), prompted: Number(r.prompted), days: r.days,
    };
  }
  return out;
}

export const sufficient = (t: EnvTotals) => t.opportunities >= MIN_OPPORTUNITIES && t.days >= MIN_DAYS;

const counts = ({ opportunities, independent, prompted }: EnvTotals) => ({ opportunities, independent, prompted });

export type Measure = { period: Period; totals: Totals; gap: GeneralizationGap; enough: boolean };

/** النسب من مجموع الفرص (لا متوسط نسب الأيام)، والفارق مدرسة ناقص بيت. البيئة بلا قياس تبقى null. */
export function measure(period: Period, totals: Totals): Measure {
  return {
    period, totals,
    gap: calculate_generalization_gap({ school: counts(totals.school), home: counts(totals.home) }),
    enough: sufficient(totals.school) && sufficient(totals.home),
  };
}

/** أسبوع القياس المنتهي اليوم. لا يعود إلى ما قبل نهاية آخر تجربة. */
export function weekEnding(today: string, notBefore?: string | null): Period {
  const from = addDaysISO(today, -6);
  return { from: notBefore && notBefore > from ? notBefore : from, to: today };
}

export type Forecast = ProgressForecast & { independent: number; opportunities: number };
/** تقدير اختياري: أسبوعان كافيان ومتشابهان في البيئتين، ودون تجربة نشطة. */
export function forecast(previous: Measure, current: Measure, trialActive: boolean): Forecast[] {
  if (trialActive || !previous.enough || !current.enough) return [];
  const envs = ["school", "home"] as const;
  if (envs.some(e => Math.abs(previous.gap[e]! - current.gap[e]!) > SIMILAR_POINTS)) return [];
  return envs.map(environment => {
    const a = previous.totals[environment], b = current.totals[environment];
    const opportunities = a.opportunities + b.opportunities, independent = a.independent + b.independent;
    return { environment, independent, opportunities, expectedRate: (100 * independent) / opportunities, basis: `${independent} من ${opportunities} خلال أسبوعين` };
  });
}
