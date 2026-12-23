/**
 * النموذج الاحتياطي لكل استدعاءات Gemini. لكل نموذج حصة وسعة مستقلتان،
 * فعند نفاد حصة الأول أو ازدحامه تُعاد المحاولة على الثاني لا على النموذج نفسه.
 */
export const fallbackModel = () => process.env.GEMINI_FALLBACK_MODEL || "gemini-3.5-flash-lite";

/** فشل من جهة الخدمة: حصة (429)، ازدحام أو خطأ خادم (5xx)، أو مهلة وانقطاع شبكة (بلا رمز حالة). أخطاء الطلب (4xx) ليست منه. */
export function isServiceFailure(error: unknown): boolean {
  const status = (error as { status?: number } | null)?.status;
  return !status || status === 429 || status >= 500;
}
