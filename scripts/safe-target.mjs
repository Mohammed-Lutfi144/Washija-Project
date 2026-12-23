// يمنع سكربتات العرض والاختبار من لمس أي قاعدة غير المحلية أو التجريبية.
/** عنوان Supabase أو التطبيق. @param {string | undefined} url */
export function assertSafeTarget(url) {
  const host = url ? new URL(url).hostname : "";
  if (["127.0.0.1", "localhost"].includes(host)) return;
  // يضبطه scripts/with-staging.mjs وحده بعد التأكد أن المشروع ليس الإنتاج
  if (host && host === process.env.STAGING_CONFIRMED_HOST) return;
  // رابط Preview: يضبطه with-staging أيضًا بعد التأكد أنه ليس رابط موقع الإنتاج
  if (host && host === process.env.PREVIEW_CONFIRMED_HOST) return;
  throw new Error("Refusing to run: the target URL is neither local nor the confirmed staging project");
}
