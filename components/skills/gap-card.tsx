import { Badge } from "@/components/ui/badge";
import { Card, CardTitle } from "@/components/ui/card";
import { ENV_LABEL } from "@/lib/agent/rules";
import type { ProgressForecast } from "@/lib/contracts/agent";
import { formatArabicDate } from "@/lib/dates";
import { MIN_DAYS, MIN_OPPORTUNITIES, sufficient, type Measure } from "@/lib/skills/metrics";
import type { Outcome } from "@/lib/skills/outcome";

const pct = (n: number) => `${Math.round(n)}%`;
const day = (iso: string) => formatArabicDate(iso, { day: "numeric", month: "long" });

export function SimulatedBadge() {
  return <Badge tone="warning">محاكاة · بيانات اصطناعية</Badge>;
}

export function gapText(m: Measure) {
  const { points, direction } = m.gap;
  if (points === null) return null;
  if (direction === "equal") return "الأداء متساوٍ في المكانين";
  return `الفارق ${Math.round(Math.abs(points))} نقطة لصالح ${direction === "school" ? "المدرسة" : "البيت"}`;
}

function Bars({ m, label }: { m: Measure; label?: string }) {
  return (
    <div className="space-y-3">
      {label && <p className="text-sm font-medium">{label}</p>}
      {(["school", "home"] as const).map(env => {
        const t = m.totals[env], rate = m.gap[env];
        return (
          <div key={env} data-testid={`rate-${env}`}>
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="font-medium">{ENV_LABEL[env]}</span>
              {rate === null
                ? <span className="text-muted">لا يوجد قياس</span>
                : <span><b className="text-base tabular-nums">{pct(rate)}</b> <span className="text-muted">{t.independent} من {t.opportunities}</span></span>}
            </div>
            <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-border" aria-hidden>
              {rate !== null && <div className={env === "school" ? "h-full rounded-full bg-sky" : "h-full rounded-full bg-primary"} style={{ width: `${rate}%` }} />}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** القياس الحالي: البسط والمقام واتجاه الفارق. غياب القياس لا يظهر صفرًا. */
export function GapCard({ m, trial, forecast }: { m: Measure; trial: boolean; forecast: ProgressForecast[] }) {
  const missing = (["school", "home"] as const).filter(e => !sufficient(m.totals[e]));
  return (
    <Card className="space-y-4" data-testid="gap-card">
      <div className="flex flex-wrap items-center gap-2">
        <CardTitle className="me-auto">{trial ? "المبادرة المستقلة خلال التجربة" : "المبادرة المستقلة هذا الأسبوع"}</CardTitle>
        {m.totals.simulated && <SimulatedBadge />}
      </div>
      <Bars m={m} />
      {missing.length ? (
        <p role="status" className="rounded-xl bg-bg p-3 text-sm text-muted">
          نحتاج ملاحظات إضافية من {missing.map(e => ENV_LABEL[e]).join(" و")} ({MIN_OPPORTUNITIES} فرص في {MIN_DAYS} أيام على الأقل لكل مكان).
        </p>
      ) : (
        <p role="status" className="rounded-xl bg-primary-soft p-3 font-medium text-primary-ink">{gapText(m)}</p>
      )}
      {forecast.length > 0 && (
        <p className="text-sm text-muted">
          تقدير الأسبوع القادم إن بقيت الظروف كما هي: {forecast.map(f => `${ENV_LABEL[f.environment]} ${pct(f.expectedRate)} (${f.basis})`).join("، ")}.
        </p>
      )}
    </Card>
  );
}

export function OutcomeCard({ outcome, period }: { outcome: Outcome; period: { from: string; to: string } }) {
  return (
    <Card className="space-y-4" data-testid="outcome-card">
      <div className="flex flex-wrap items-center gap-2">
        <CardTitle className="me-auto">نتيجة التجربة</CardTitle>
        {outcome.simulated && <SimulatedBadge />}
        <Badge tone={outcome.verdict === "sustain" ? "success" : "warning"}>{outcome.verdict === "sustain" ? "التثبيت والمتابعة" : "تحتاج مراجعة"}</Badge>
      </div>
      <p className="text-sm text-muted">فترة المتابعة من {day(period.from)} إلى {day(period.to)}</p>
      <div className="grid gap-6 sm:grid-cols-2">
        <div><Bars m={outcome.before} label="قبل التجربة" /><p className="mt-2 text-sm text-muted">{gapText(outcome.before)}</p></div>
        <div><Bars m={outcome.after} label="خلال التجربة" /><p className="mt-2 text-sm text-muted">{gapText(outcome.after)}</p></div>
      </div>
      <p className="rounded-xl bg-bg p-3">{outcome.message}</p>
    </Card>
  );
}
