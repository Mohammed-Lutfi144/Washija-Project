import "server-only";

/** نافذة دقيقة في ذاكرة الخادم للمسارات الخفيفة. تشغيل الوكيل نفسه محدود من القاعدة في startRun. */
const hits = new Map<string, number[]>();
export function allow(userId: string, route: "action" | "pulse", now = Date.now()): boolean {
  const key = route + userId, max = route === "action" ? 30 : 150;
  const recent = (hits.get(key) ?? []).filter(t => now - t < 60_000);
  if (hits.size > 5_000) hits.clear();
  hits.set(key, recent.length < max ? [...recent, now] : recent);
  return recent.length < max;
}
