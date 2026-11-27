import "server-only";

/**
 * حدّ بسيط لمحاولات الدخول الفاشلة (PLAN-ACCOUNTS 7) بحسب اسم المستخدم وعنوان IP.
 * في الذاكرة لكل نسخة خادم: يحدّ من التخمين السريع، لكنه لا يُشارك بين نسخ Vercel المتعددة.
 * (لحماية أقوى لاحقًا: تخزين مشترك مثل Upstash Redis.)
 */
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS = { user: 8, ip: 30 } as const;

const fails = new Map<string, number[]>();

function recent(key: string, now: number) {
  const list = (fails.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (list.length) fails.set(key, list);
  else fails.delete(key);
  return list;
}

export function isLoginBlocked(username: string, ip: string, now = Date.now()): boolean {
  return recent(`u:${username}`, now).length >= MAX_FAILS.user || recent(`ip:${ip}`, now).length >= MAX_FAILS.ip;
}

export function recordLoginFailure(username: string, ip: string, now = Date.now()) {
  for (const key of [`u:${username}`, `ip:${ip}`]) fails.set(key, [...recent(key, now), now]);
}

export function clearLoginFailures(username: string) {
  fails.delete(`u:${username}`);
}
