/** قوائم الخيارات والاقتراحات السريعة المشتركة. */

export const NEED_TYPES = [
  "توحد",
  "متلازمة داون",
  "فرط حركة وتشتت انتباه",
  "صعوبات تعلم",
  "إعاقة ذهنية",
  "تأخر نطق",
  "أخرى",
] as const;

export const NEED_LEVELS = ["بسيط", "متوسط", "شديد"] as const;

export const COMMUNICATION_MODES = ["لفظي", "جزئي", "إشارات", "صور (PECS)", "جهاز تواصل"] as const;

export const BEHAVIOR_SCALE = [
  { value: 1, emoji: "😣", label: "صعب جدًا" },
  { value: 2, emoji: "😟", label: "صعب" },
  { value: 3, emoji: "😐", label: "متوسط" },
  { value: 4, emoji: "🙂", label: "جيد" },
  { value: 5, emoji: "😄", label: "ممتاز" },
] as const;

/** اقتراحات سريعة تُدرج في حقول التوثيق اليومي. */
export const LOG_CHIPS = {
  learned_today: [
    "تعرّف على الألوان",
    "عدّ حتى 10",
    "طابق الصور المتشابهة",
    "رتّب تسلسل خطوات",
    "تعلّم كلمات جديدة",
    "مارس مهارة القص",
  ],
  behavior_notes: [
    "تجاوب مع التعليمات",
    "احتاج تذكيرًا متكررًا",
    "هادئ ومتعاون",
    "انتظر دوره",
    "تشتّت في بعض الأوقات",
    "هدأ بعد استراحة حركية",
  ],
  strengths_today: [
    "أنهى المهمة باستقلالية",
    "ساعد زميله",
    "أبدع في النشاط الفني",
    "تذكّر ما تعلّمه أمس",
    "عبّر عن طلبه بوضوح",
  ],
  teacher_notes: [
    "شكرًا على متابعتكم",
    "نرجو إرسال الأدوات اللازمة",
    "استمروا في التشجيع",
    "سنكرر النشاط غدًا",
  ],
} as const;

export const RESPONSE_STATUS = {
  done: { label: "تم", tone: "success" },
  partial: { label: "جزئيًا", tone: "warning" },
  not_done: { label: "لم يتم", tone: "gentle" },
} as const;
