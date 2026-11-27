const TZ = "Asia/Riyadh";

/** تاريخ اليوم بصيغة YYYY-MM-DD بتوقيت المركز. */
export function todayISO(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(now);
}

/** تاريخ عربي مقروء، مثل: الخميس 26 نوفمبر. */
export function formatArabicDate(iso: string, opts: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" }) {
  return new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { timeZone: "UTC", ...opts }).format(new Date(`${iso}T00:00:00Z`));
}

/** العمر بالسنوات من تاريخ الميلاد. */
export function ageInYears(birthISO: string, now = new Date()): number {
  const b = new Date(`${birthISO}T00:00:00Z`);
  let age = now.getUTCFullYear() - b.getUTCFullYear();
  const m = now.getUTCMonth() - b.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < b.getUTCDate())) age--;
  return age;
}

/** تاريخ قبل n يوم من تاريخ معطى (YYYY-MM-DD)، دالة نقية. */
export function addDaysISO(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
