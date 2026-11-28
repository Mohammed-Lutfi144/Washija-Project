/**
 * قياس الأداء (PLAN-ACCOUNTS المرحلة «ز»).
 *  - perfFetch: يلفّ fetch لعملاء Supabase فيسجّل لكل جولة شبكة: الطريقة والمسار (بلا سلسلة الاستعلام)
 *    والمدة. لا معرّفات ولا قيم ولا ترويسات ولا أجسام — المسار مثل /rest/v1/students فقط.
 *  - serverTiming: يبني ترويسة Server-Timing من مدد مسمّاة (أرقام فقط).
 * السجلات تُكتب فقط عند PERF_LOG=1 (القياس المحلي)، والترويسة دائمًا (مدد بلا بيانات).
 */
export const PERF_LOG = process.env.PERF_LOG === "1";

export function perfLog(scope: string, label: string, startedAt: number, ms: number) {
  if (PERF_LOG) console.log(`[perf] ${startedAt.toFixed(0)} ${ms.toFixed(1)} ${scope} ${label}`);
}

export function perfFetch(scope: string): typeof fetch {
  return async (input, init) => {
    if (!PERF_LOG) return fetch(input, init);
    const at = Date.now();
    const t0 = performance.now();
    try {
      return await fetch(input, init);
    } finally {
      const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const method = init?.method ?? (input instanceof Request ? input.method : "GET");
      perfLog(scope, `${method} ${new URL(raw).pathname}`, at, performance.now() - t0);
    }
  };
}

/** قياس دالة غير متزامنة؛ يُرجع النتيجة والمدة. */
export async function timed<T>(fn: () => Promise<T>): Promise<[T, number]> {
  const t0 = performance.now();
  const r = await fn();
  return [r, performance.now() - t0];
}

export const serverTiming = (parts: Record<string, number>) =>
  Object.entries(parts)
    .map(([k, v]) => `${k};dur=${v.toFixed(1)}`)
    .join(", ");
