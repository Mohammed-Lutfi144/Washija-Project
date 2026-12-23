import type { Bi } from "../agent/rules";

/** when: عبارة تُكمل «أثناء…» في السؤال والاقتراح. */
export type CatalogSkill = { key: string; name: Bi; definition: Bi; when: Bi };

/** مهارات شائعة في التربية الخاصة، كلها قابلة للملاحظة والعدّ في المدرسة والبيت. الصياغة تنتظر مراجعة تربوية. */
export const CATALOG: CatalogSkill[] = [
  {
    key: "help", name: { ar: "طلب المساعدة باستقلالية", en: "Asking for help independently" }, when: { ar: "أثناء اللعب", en: "during play" },
    definition: { ar: "أثناء اللعب، يطلب المساعدة من تلقاء نفسه بكلمة أو إشارة أو بطاقة أو جهاز تواصل. إذا ذكّره شخص أولًا، نحسبها محاولة بمساعدة.", en: "During play, the child asks for help without a reminder, using a word, gesture, card or communication device. If someone reminds the child first, it counts as prompted." },
  },
  {
    key: "request", name: { ar: "طلب شيء يريده", en: "Requesting something wanted" }, when: { ar: "أثناء الوجبات", en: "at mealtimes" },
    definition: { ar: "أثناء الوجبات، يطلب ما يريده بكلمة أو إشارة أو صورة أو جهاز تواصل دون أن يذكّره أحد.", en: "At mealtimes, the child requests a wanted item with a word, gesture, picture or communication device, without a reminder." },
  },
  {
    key: "choice", name: { ar: "الاختيار بين شيئين", en: "Choosing between two things" }, when: { ar: "عند تقديم الخيارات", en: "when choices are offered" },
    definition: { ar: "عندما يُعرض عليه شيئان، يختار أحدهما بكلمة أو إشارة أو نظرة واضحة دون أن يختار عنه أحد.", en: "When two things are offered, the child chooses one with a word, gesture or clear look, without someone choosing for them." },
  },
  {
    key: "turn", name: { ar: "انتظار الدور", en: "Waiting for a turn" }, when: { ar: "أثناء اللعب مع الآخرين", en: "during play with others" },
    definition: { ar: "أثناء لعبة مشتركة، ينتظر دوره حتى يحين دون تذكير.", en: "In a shared game, the child waits until it is their turn without a reminder." },
  },
  {
    key: "instruction", name: { ar: "اتباع تعليمة من خطوة واحدة", en: "Following a one-step instruction" }, when: { ar: "أثناء الروتين اليومي", en: "during daily routines" },
    definition: { ar: "أثناء الروتين اليومي، ينفّذ تعليمة واحدة بعد سماعها أو رؤيتها مرة واحدة، دون إعادة أو مساعدة.", en: "During daily routines, the child follows one instruction after hearing or seeing it once, without repetition or help." },
  },
  {
    key: "tidy", name: { ar: "ترتيب الأغراض بعد النشاط", en: "Tidying up after an activity" }, when: { ar: "عند نهاية النشاط", en: "at the end of an activity" },
    definition: { ar: "عند نهاية النشاط، يعيد الأغراض إلى مكانها دون تذكير.", en: "At the end of an activity, the child puts things back in place without a reminder." },
  },
];
const CUSTOM_WHEN: Bi = { ar: "أثناء النشاط", en: "during the activity" };

export type SkillText = { skill_key: string; name: string; definition: string };
export const catalogSkill = (key: string) => CATALOG.find(s => s.key === key);
/** المخصصة تظهر كما كتبتها المعلمة في اللغتين. */
export function skillText(row: SkillText, lang: "ar" | "en"): { name: string; definition: string } {
  const known = catalogSkill(row.skill_key);
  return known ? { name: known.name[lang], definition: known.definition[lang] } : { name: row.name, definition: row.definition };
}
export const skillWhen = (key: string): Bi => catalogSkill(key)?.when ?? CUSTOM_WHEN;

export const GOALS = [60, 70, 80, 90, 100] as const;
export const DEFAULT_GOAL = 80;
