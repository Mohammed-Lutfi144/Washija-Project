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

/** أسباب التنفيذ الجزئي أو عدم التنفيذ (القسم 6.4) — مطابقة لبيانات العرض. */
export const RESPONSE_REASONS = [
  "ضيق الوقت",
  "الطفل رفض أو لم يتفاعل",
  "الطفل متعب أو مريض",
  "لم أفهم طريقة النشاط",
  "الأدوات غير متوفرة",
  "النشاط صعب على الطفل",
  "ظرف عائلي",
  "أخرى",
] as const;

export const UNCLEAR_REASON = "لم أفهم طريقة النشاط";

/** رسالة تشجيع بعد تسجيل الاستجابة — لا لوم أبدًا. */
export const RESPONSE_THANKS = {
  done: "رائع! شكرًا لكم، كل نشاط تنفذونه يقرّب طفلكم من هدفه.",
  partial: "أحسنتم، كل محاولة مهمة. سيطّلع المعلم على ملاحظتكم.",
  not_done: "لا بأس أبدًا، الأيام تختلف. شكرًا لإخباركم، سيساعد هذا المعلم في اختيار الأنسب.",
} as const;

export const PATTERN_CATEGORY = {
  strength: { label: "تميّز", tone: "accent" },
  learning: { label: "تعلّم", tone: "sky" },
  behavior: { label: "سلوك", tone: "primary" },
  home_engagement: { label: "تفاعل الأسرة", tone: "lavender" },
} as const;

export const PATTERN_SCOPE = { weekly: "أسبوعي", biweekly: "نصف شهري", longterm: "طويل المدى" } as const;
