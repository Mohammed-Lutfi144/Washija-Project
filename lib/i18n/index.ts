import { ar } from "./ar";
import { en } from "./en";

export type Lang = "ar" | "en";
export type Dict = typeof ar;
export const LANG_COOKIE = "wsh-lang";
export const dict = (lang: Lang): Dict => (lang === "en" ? en : ar);
export const dirOf = (lang: Lang) => (lang === "en" ? "ltr" : "rtl");
/** الصفحات المترجمة فقط. ما عداها يبقى عربيًا مهما كانت اللغة المختارة. */
export const LOCALIZED = /^\/(demo|teacher\/agent|parent\/skill)(\/|$)/;

/** يضبط lang وdir على <html> قبل الرسم الأول، للصفحات المترجمة فقط. */
export const LANG_SCRIPT = `(function(){try{if(/(^|; )${LANG_COOKIE}=en/.test(document.cookie)&&${LOCALIZED.toString()}.test(location.pathname)){var h=document.documentElement;h.lang="en";h.dir="ltr"}}catch(e){}})()`;

export const formatDay = (iso: string, lang: Lang, opts: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" }) =>
  new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "ar-SA-u-ca-gregory-nu-latn", { timeZone: "UTC", ...opts }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));
export const formatTime = (iso: string, lang: Lang) =>
  new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "ar-SA-u-nu-latn", { timeZone: "Asia/Riyadh", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** أسماء بيانات العرض الخيالية بالإنجليزية. أي اسم آخر يظهر كما هو. */
const NAMES: Record<string, string> = {
  "سامي": "Sami", "ليان": "Layan", "نوّاف": "Nawaf", "المعلمة نورة": "Ms. Noura", "معلمة أخرى": "Another teacher", "أم سامي": "Sami's mother", "أم نوّاف": "Nawaf's mother", "ولي أمر آخر": "Another parent",
};
export const nameIn = (name: string, lang: Lang) => (lang === "en" ? NAMES[name] ?? name : name);
