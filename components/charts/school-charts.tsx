"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartFrame, Legend } from "./chart-frame";
import { formatArabicDate } from "@/lib/dates";

const C = {
  primary: "var(--primary)",
  grid: "var(--border)",
  text: "var(--muted)",
  done: "var(--chart-done)",
  partial: "var(--chart-partial)",
  notDone: "var(--chart-not-done)",
  neutral: "var(--chart-neutral)",
};
const axisTick = { fill: C.text, fontSize: 12 };

/** معدل التوثيق أسبوعيًا (سلسلة واحدة، بلا مفتاح ألوان). */
export function WeeklyDocumentationChart({ weekly }: { weekly: { week_start: string; expected: number; documented: number }[] }) {
  const data = weekly.map((w) => ({
    week: formatArabicDate(w.week_start, { day: "numeric", month: "short" }),
    rate: w.expected ? Math.round((w.documented / w.expected) * 100) : 0,
    documented: w.documented,
    expected: w.expected,
  }));
  return (
    <ChartFrame
      title="معدل التوثيق أسبوعيًا"
      subtitle="أيام التوثيق ÷ أيام الدراسة المتوقعة لكل الطلاب"
      table={{ head: ["الأسبوع", "المعدل", "موثّق", "متوقع"], rows: data.map((d) => [d.week, `${d.rate}%`, d.documented, d.expected]) }}
    >
      <div className="h-52 w-full" dir="ltr">
        <ResponsiveContainer>
          <BarChart data={data} margin={{ top: 8, right: 4, left: 4, bottom: 0 }} barCategoryGap="30%">
            <CartesianGrid vertical={false} stroke={C.grid} />
            <XAxis dataKey="week" reversed tick={axisTick} tickLine={false} axisLine={{ stroke: C.grid }} />
            <YAxis orientation="right" domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v) => `${v}%`} tick={axisTick} tickLine={false} axisLine={false} width={40} />
            <Tooltip
              cursor={{ fill: "var(--primary-soft)" }}
              content={({ active, payload }) =>
                active && payload?.length ? (
                  <div dir="rtl" className="rounded-xl border border-border bg-surface px-3 py-2 text-sm shadow-md">
                    <p className="font-medium">أسبوع {payload[0].payload.week}</p>
                    <p className="text-muted">
                      المعدل: <span className="font-medium text-text tabular-nums">{payload[0].payload.rate}%</span> ({payload[0].payload.documented} من {payload[0].payload.expected})
                    </p>
                  </div>
                ) : null
              }
            />
            <Bar dataKey="rate" fill={C.primary} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartFrame>
  );
}

/** توزيع استجابات الأهل للأنشطة (آخر 14 يومًا). */
export function ResponsesDistribution({ a }: { a: { total: number; done: number; partial: number; not_done: number; no_response: number } }) {
  const items = [
    { label: "تم", value: a.done, color: C.done },
    { label: "جزئيًا", value: a.partial, color: C.partial },
    { label: "لم يتم", value: a.not_done, color: C.notDone },
    { label: "بلا استجابة", value: a.no_response, color: C.neutral },
  ];
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ChartFrame title="استجابات الأهل للأنشطة" subtitle={`آخر 14 يومًا · ${a.total} نشاطًا`} table={{ head: ["الاستجابة", "العدد"], rows: items.map((i) => [i.label, i.value]) }}>
      <Legend items={items.map((i) => ({ label: i.label, color: i.color, dot: true }))} />
      <ul className="mt-2 space-y-2">
        {items.map((i) => (
          <li key={i.label} className="grid grid-cols-[6rem_1fr] items-center gap-3 text-sm" title={`${i.label}: ${i.value}`}>
            <span>{i.label}</span>
            <span className="flex items-center gap-2">
              <span className="h-3 rounded-e-[4px]" style={{ width: `${(i.value / max) * 100}%`, minWidth: i.value ? 6 : 0, background: i.color }} aria-hidden />
              <span className="tabular-nums text-muted">{i.value}</span>
            </span>
          </li>
        ))}
      </ul>
    </ChartFrame>
  );
}
