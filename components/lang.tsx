"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Languages } from "lucide-react";
import { dict, dirOf, LANG_COOKIE, LOCALIZED, type Dict, type Lang } from "@/lib/i18n";

const read = (): Lang => (new RegExp(`(^|; )${LANG_COOKIE}=en`).test(document.cookie) ? "en" : "ar");
function apply(path: string) {
  const lang: Lang = LOCALIZED.test(path) ? read() : "ar";
  document.documentElement.lang = lang;
  document.documentElement.dir = dirOf(lang);
}

/** التنقل داخل التطبيق لا يعيد تشغيل النص المضمّن. */
export function LangSync() {
  const path = usePathname();
  useEffect(() => apply(path), [path]);
  return null;
}

/** للغلاف الثابت قبل معرفة اللغة. */
export const BothLangs = ({ text }: { text: (t: Dict) => string }) => <><span className="only-ar">{text(dict("ar"))}</span><span className="only-en">{text(dict("en"))}</span></>;

export function LangToggle({ lang }: { lang: Lang }) {
  const router = useRouter();
  const path = usePathname();
  const t = dict(lang);
  return (
    <button type="button" aria-label={t.languageLabel} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border bg-surface px-3 text-sm font-medium hover:bg-primary-soft"
      onClick={() => {
        document.cookie = `${LANG_COOKIE}=${lang === "en" ? "ar" : "en"}; path=/; max-age=31536000; samesite=lax`;
        apply(path);
        router.refresh();
      }}>
      <Languages className="h-4 w-4" aria-hidden />{t.language}
    </button>
  );
}

/** نص يظهر بلغة الواجهة على الصفحات المترجمة، وبالعربية في غيرها. */
export function useLocalized(lang: Lang): Lang {
  return LOCALIZED.test(usePathname()) ? lang : "ar";
}
export function SignOutLabel({ lang }: { lang: Lang }) {
  return dict(useLocalized(lang)).signOut;
}
export const SignOutFallback = () => <BothLangs text={t => t.signOut} />;
export function LocalName({ name, en, lang }: { name: string; en: string; lang: Lang }) {
  return useLocalized(lang) === "en" ? en : name;
}
