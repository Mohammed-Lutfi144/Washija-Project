// يمنع سكربتات العرض والاختبار من لمس أي قاعدة غير المحلية دون تأكيد صريح.
/** عنوان Supabase أو التطبيق. @param {string | undefined} url */
export function assertSafeTarget(url) {
  const host = url ? new URL(url).hostname : "";
  if (["127.0.0.1", "localhost"].includes(host)) return;
  // يضبطه scripts/live-db.mjs وحده بعد تأكيد معرّف المشروع، ولسكربتات محصورة في مدرسة عرض الوكيل
  if (host && host === process.env.LIVE_DB_CONFIRMED_HOST) return;
  throw new Error("Refusing to run: the target URL is neither local nor explicitly confirmed");
}
