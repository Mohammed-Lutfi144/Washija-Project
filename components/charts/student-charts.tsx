"use client";

import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartFrame, Legend } from "./chart-frame";

// ألوان من الرموز (globals.css): الأساسي للمتوسط، ومحايد للقيم اليومية، وألوان الرسوم المتحقق منها للاستجابات
const C = {
  primary: "var(--primary)",
  neutral: "var(--chart-neutral)",
  done: "var(--chart-done)",
  partial: "var(--chart-partial)",
  notDone: "var(--chart-not-done)",
  grid: "var(--border)",
  text: "var(--muted)",
  surface: "var(--surface)",
};

const axisTick = { fill: C.text, fontSize: 12 };

function TooltipBox({ title, rows }: { title: string; rows: { label: string; value: string; color?: string }[] }) {
  return (
    <div dir="rtl" className="rounded-xl border border-border bg-surface px-3 py-2 text-sm shadow-md">
      <p className="mb-1 font-medium">{title}</p>
      {rows.map((r) => (
        <p key={r.label} className="flex items-center gap-1.5 text-muted">
          {r.color && <span className="inline-block h-2 w-2 rounded-full" style={{ background: r.color }} aria-hidden />}
          {r.label}: <span className="font-medium text-text tabular-nums">{r.value}</span>
        </p>
      ))}
    </div>
  );
}

export type BehaviorPoint = { date: string; label: string; score: number | null };

/** متوسط متحرك لآخر n قيم متاحة (أيام الدوام). */
function movingAverage(points: BehaviorPoint[], n = 5) {
  return points.map((p, i) => {
    const win = points.slice(Math.max(0, i - n + 1), i + 1).map((x) => x.score).filter((x): x is number => x != null);
    return { ...p, ma: win.length >= Math.min(3, n) ? Math.round((win.reduce((a, b) => a + b, 0) / win.length) * 10) / 10 : null };
  });
}

/** خط درجة السلوك عبر الزمن + متوسط متحرك 5 أيام. */
export function BehaviorChart({ points, compact = false }: { points: BehaviorPoint[]; compact?: boolean }) {
  const data = movingAverage(points);
  return (
    <ChartFrame
      title={compact ? "تطور السلوك" : "درجة السلوك عبر الزمن"}
      subtitle={compact ? "المتوسط المتحرك لآخر 5 أيام" : "من 1 (صعب جدًا) إلى 5 (ممتاز)"}
      table={{ head: ["التاريخ", "الدرجة", "متوسط 5 أيام"], rows: data.map((d) => [d.label, d.score ?? "—", d.ma ?? "—"]) }}
    >
      <Legend
        items={compact ? [{ label: "متوسط 5 أيام", color: C.primary }] : [{ label: "الدرجة اليومية", color: C.neutral, dot: true }, { label: "متوسط 5 أيام", color: C.primary }]}
      />
      <div className="h-56 w-full" dir="ltr">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={C.grid} />
            <XAxis dataKey="label" reversed tick={axisTick} tickLine={false} axisLine={{ stroke: C.grid }} interval="preserveStartEnd" minTickGap={24} />
            <YAxis orientation="right" domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} tick={axisTick} tickLine={false} axisLine={false} width={24} />
            <Tooltip
              cursor={{ stroke: C.text, strokeDasharray: "3 3" }}
              content={({ active, payload }) =>
                active && payload?.length ? (
                  <TooltipBox
                    title={payload[0].payload.label}
                    rows={[
                      ...(compact ? [] : [{ label: "الدرجة", value: String(payload[0].payload.score ?? "—"), color: C.neutral }]),
                      { label: "متوسط 5 أيام", value: String(payload[0].payload.ma ?? "—"), color: C.primary },
                    ]}
                  />
                ) : null
              }
            />
            {!compact && (
              <Line type="monotone" dataKey="score" stroke="none" dot={{ r: 4, fill: C.neutral, stroke: C.surface, strokeWidth: 2 }} activeDot={{ r: 6 }} isAnimationActive={false} />
            )}
            <Line type="monotone" dataKey="ma" stroke={C.primary} strokeWidth={2} dot={false} activeDot={{ r: 5, stroke: C.surface, strokeWidth: 2 }} connectNulls isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </ChartFrame>
  );
}

export type WeekResponses = { week: string; done: number; partial: number; not_done: number };

/** أعمدة التزام الأهل أسبوعيًا (تم/جزئيًا/لم يتم) — مكدّسة بفاصل 2px. */
export function WeeklyResponsesChart({ weeks }: { weeks: WeekResponses[] }) {
  const series = [
    { key: "done", label: "تم", color: C.done },
    { key: "partial", label: "جزئيًا", color: C.partial },
    { key: "not_done", label: "لم يتم", color: C.notDone },
  ] as const;
  return (
    <ChartFrame
      title="التزام الأهل بالأنشطة أسبوعيًا"
      table={{ head: ["الأسبوع", "تم", "جزئيًا", "لم يتم"], rows: weeks.map((w) => [w.week, w.done, w.partial, w.not_done]) }}
    >
      <Legend items={series.map((s) => ({ label: s.label, color: s.color, dot: true }))} />
      <div className="h-52 w-full" dir="ltr">
        <ResponsiveContainer>
          <BarChart data={weeks} margin={{ top: 8, right: 4, left: 4, bottom: 0 }} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke={C.grid} />
            <XAxis dataKey="week" reversed tick={axisTick} tickLine={false} axisLine={{ stroke: C.grid }} />
            <YAxis orientation="right" allowDecimals={false} tick={axisTick} tickLine={false} axisLine={false} width={24} />
            <Tooltip
              cursor={{ fill: "var(--primary-soft)" }}
              content={({ active, payload }) =>
                active && payload?.length ? (
                  <TooltipBox
                    title={`أسبوع ${payload[0].payload.week}`}
                    rows={series.map((s) => ({ label: s.label, value: String(payload[0].payload[s.key]), color: s.color }))}
                  />
                ) : null
              }
            />
            {series.map((s, i) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                stackId="r"
                fill={s.color}
                stroke={C.surface}
                strokeWidth={2}
                radius={i === series.length - 1 ? [4, 4, 0, 0] : 0}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartFrame>
  );
}

/** أكثر أسباب عدم التنفيذ (أعمدة أفقية، سلسلة واحدة بلا مفتاح). */
export function ReasonsChart({ reasons }: { reasons: { reason: string; count: number }[] }) {
  if (!reasons.length) return null;
  const max = Math.max(...reasons.map((r) => r.count));
  return (
    <ChartFrame title="أكثر أسباب عدم التنفيذ" subtitle="من استجابات «جزئيًا» و«لم يتم»" table={{ head: ["السبب", "عدد المرات"], rows: reasons.map((r) => [r.reason, r.count]) }}>
      {/* أعمدة HTML بسيطة: تحافظ على اتجاه RTL وقراءة التسميات العربية الطويلة */}
      <ul className="space-y-2">
        {reasons.map((r) => (
          <li key={r.reason} className="grid grid-cols-[minmax(7rem,40%)_1fr] items-center gap-3 text-sm" title={`${r.reason}: ${r.count}`}>
            <span className="truncate">{r.reason}</span>
            <span className="flex items-center gap-2">
              <span className="h-3 rounded-e-[4px]" style={{ width: `${(r.count / max) * 100}%`, minWidth: 6, background: C.primary }} aria-hidden />
              <span className="tabular-nums text-muted">{r.count}</span>
            </span>
          </li>
        ))}
      </ul>
    </ChartFrame>
  );
}
