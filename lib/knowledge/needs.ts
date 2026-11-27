/** مفاتيح need_types في قاعدة المعرفة المقابلة لنوع احتياج الطالب (بالعربية كما يُخزّن). */
const MAP: [RegExp, string][] = [
  [/توحد/, "autism"],
  [/داون/, "down-syndrome"],
  [/فرط|تشتت/, "adhd"],
  [/صعوبات تعلم/, "learning-disabilities"],
  [/نطق|لغة|كلام/, "speech-delay"],
  [/إعاقة ذهنية|ذهني/, "intellectual-disability"],
];

export function needKeysFor(needType: string | null | undefined): string[] {
  if (!needType) return [];
  return MAP.filter(([re]) => re.test(needType)).map(([, k]) => k);
}
