import { Badge } from "@/components/ui/badge";
import { Card, CardTitle } from "@/components/ui/card";
import { dict, formatDay, type Dict, type Lang } from "@/lib/i18n";
import { MIN_DAYS, MIN_OPPORTUNITIES, sufficient, type Forecast, type Measure } from "@/lib/skills/metrics";
import type { Outcome } from "@/lib/skills/outcome";

const pct = (n: number) => `${Math.round(n)}%`;

export function gapText(m: Measure, t: Dict) {
  const { points, direction } = m.gap;
  if (points === null || direction === "unknown") return null;
  return direction === "equal" ? t.gap.equal : t.gap.points(Math.round(Math.abs(points)), direction);
}

function Bars({ m, t, label, goal }: { m: Measure; t: Dict; label?: string; goal?: number }) {
  return (
    <div className="space-y-3">
      {label && <p className="text-sm font-medium">{label}</p>}
      {(["school", "home"] as const).map(env => {
        const totals = m.totals[env], rate = m.gap[env];
        return (
          <div key={env} data-testid={`rate-${env}`}>
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="font-medium">{t.env[env]}</span>
              {rate === null
                ? <span className="text-muted">{t.gap.none}</span>
                : <span><b className="text-base tabular-nums">{pct(rate)}</b> <span className="text-muted">{t.gap.of(totals.independent, totals.opportunities)}</span></span>}
            </div>
            <div className="relative mt-1" aria-hidden>
            <div className="h-2.5 overflow-hidden rounded-full bg-border">
              {rate !== null && <div className={env === "school" ? "h-full rounded-full bg-sky" : "h-full rounded-full bg-primary"} style={{ width: `${rate}%` }} />}
            </div>
              {goal && <span className="absolute -top-0.5 h-3.5 w-0.5 rounded bg-text" style={{ insetInlineStart: `calc(${goal}% - 1px)` }} />}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** القياس الحالي: البسط والمقام واتجاه الفارق. غياب القياس لا يظهر صفرًا. */
export function GapCard({ m, trial, forecast, goal, lang }: { m: Measure; trial: boolean; forecast: Forecast[]; goal: number; lang: Lang }) {
  const t = dict(lang);
  const missing = (["school", "home"] as const).filter(e => !sufficient(m.totals[e]));
  return (
    <Card className="space-y-4" data-testid="gap-card">
      <div className="flex flex-wrap items-center gap-2">
        <CardTitle className="me-auto">{trial ? t.gap.trialTitle : t.gap.title}</CardTitle>
        {m.totals.simulated && <Badge tone="warning">{t.simulated}</Badge>}
      </div>
      <Bars m={m} t={t} goal={goal} />
      <p className="flex items-center gap-2 text-sm text-muted"><span aria-hidden className="h-3.5 w-0.5 rounded bg-text" />{t.choose.goalIs(goal)}</p>
      {missing.length ? (
        <p role="status" className="rounded-xl bg-bg p-3 text-sm text-muted">{t.gap.need(missing.map(e => t.env[e]).join(t.gap.and), MIN_OPPORTUNITIES, MIN_DAYS)}</p>
      ) : (
        <p role="status" className="rounded-xl bg-primary-soft p-3 font-medium text-primary-ink">{gapText(m, t)}</p>
      )}
      {forecast.length > 0 && (
        <p className="text-sm text-muted">
          {t.gap.forecast(forecast.map(f => `${t.env[f.environment]} ${pct(f.expectedRate)} (${t.gap.of(f.independent, f.opportunities)} ${t.gap.twoWeeks})`).join(lang === "en" ? ", " : "، "))}
        </p>
      )}
    </Card>
  );
}

export function OutcomeCard({ outcome, lang }: { outcome: Outcome; lang: Lang }) {
  const t = dict(lang);
  const { from, to } = outcome.after.period;
  const day = (iso: string) => formatDay(iso, lang, { day: "numeric", month: "long" });
  return (
    <Card className="space-y-4" data-testid="outcome-card">
      <div className="flex flex-wrap items-center gap-2">
        <CardTitle className="me-auto">{t.outcome.title}</CardTitle>
        {outcome.simulated && <Badge tone="warning">{t.simulated}</Badge>}
        <Badge tone={outcome.verdict === "sustain" ? "success" : "warning"}>{t.verdicts[outcome.verdict]}</Badge>
      </div>
      <p className="text-sm text-muted">{t.outcome.period(day(from), day(to))}</p>
      <div className="grid gap-6 sm:grid-cols-2">
        <div><Bars m={outcome.before} t={t} label={t.outcome.before} /><p className="mt-2 text-sm text-muted">{gapText(outcome.before, t)}</p></div>
        <div><Bars m={outcome.after} t={t} label={t.outcome.after} /><p className="mt-2 text-sm text-muted">{gapText(outcome.after, t)}</p></div>
      </div>
      <p className="rounded-xl bg-bg p-3">{t.outcome.text(outcome.reason, outcome.environment)}</p>
    </Card>
  );
}
