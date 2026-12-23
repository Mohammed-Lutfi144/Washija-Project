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

/** مكان من القائمة المقترحة يظهر بلغة الواجهة، وما كتبته المعلمة يبقى كما هو. */
export function placeIn(place: string | null, hints: "schoolHints" | "homeHints", lang: Lang) {
  const known = [ar, en].map(d => d.choose[hints].indexOf(place ?? "")).find(i => i >= 0);
  return known === undefined ? place : dict(lang).choose[hints][known];
}

/** أسماء بيانات العرض الخيالية بالإنجليزية. أي اسم آخر يظهر كما هو. */
const NAMES: Record<string, string> = {
  "سامي": "Sami", "ليان": "Layan", "نوّاف": "Nawaf", "المعلمة نورة": "Ms. Noura", "معلمة أخرى": "Another teacher", "أم سامي": "Sami's mother", "أم نوّاف": "Nawaf's mother", "ولي أمر آخر": "Another parent",
};
/** عناوين ملفات knowledge/ بالإنجليزية. الملفات نفسها عربية. */
const REFERENCES: Record<string, string> = {
  "دعم التركيز لدى الطفل ذي فرط الحركة وتشتت الانتباه": "Supporting focus in a child with ADHD",
  "تنظيم المهام والروتين للطفل ذي فرط الحركة وتشتت الانتباه": "Organizing tasks and routines for a child with ADHD",
  "التواصل مع الطفل ذي التوحد": "Communicating with an autistic child",
  "نوبات الانهيار لدى الطفل ذي التوحد": "Meltdowns in autistic children",
  "الروتين والتعامل مع التغيير لدى الطفل ذي التوحد": "Routine and handling change for an autistic child",
  "الاختلافات الحسية لدى الطفل ذي التوحد": "Sensory differences in autistic children",
  "التعامل مع نوبات الغضب والسلوك الصعب في البيت": "Handling tantrums and challenging behaviour at home",
  "المهارات الحركية لدى الطفل ذي متلازمة داون": "Motor skills in a child with Down syndrome",
  "النطق واللغة لدى الطفل ذي متلازمة داون": "Speech and language in a child with Down syndrome",
  "صعوبات الحساب والمسائل ودعمها في البيت": "Math difficulties and support at home",
  "صعوبات القراءة ودعمها في البيت": "Reading difficulties and support at home",
  "رعاية الوالدين لأنفسهم": "Self-care for parents",
  "التعزيز الإيجابي: كيف نشجع السلوك الجيد": "Positive reinforcement: encouraging good behaviour",
  "اللعب الهادف والأنشطة المنزلية": "Purposeful play and home activities",
  "روتين النوم الصحي للطفل": "A healthy sleep routine",
  "تأخر النطق واللغة وكيف ندعمه في البيت": "Speech and language delay, and support at home",
  "متى أراجع الطبيب أو المختص؟": "When to see a doctor or specialist",
};
export const referenceIn = (title: string, lang: Lang) => (lang === "en" ? REFERENCES[title] ?? title : title);
export const nameIn = (name: string, lang: Lang) => (lang === "en" ? NAMES[name] ?? name : name);
