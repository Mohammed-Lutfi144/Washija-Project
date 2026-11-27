/**
 * مولّد البيانات التجريبية لوَشيجة — بيانات مستعارة بالكامل، لا تمثل أطفالًا حقيقيين.
 * حتمي (PRNG ببذرة ثابتة) حتى تتكرر النتيجة نفسها في كل تهيئة.
 *
 * الأنماط المزروعة عمدًا (ليكتشفها تحليل الأنماط في المرحلة 6):
 *  سامي  (توحد)          : يهدأ بعد النشاط الحركي [دائم منذ اليوم الأول] · تراجع التركيز يوم الأحد [أسبوعي] · براعة في المطابقة البصرية [تميّز ثابت]
 *  ليان  (متلازمة داون)   : تتعلم عبر الأناشيد [تميّز دائم] · تحسّن تدريجي في المهارات الدقيقة [اتجاه تحسن] · التزام أسري عالٍ
 *  يوسف  (فرط حركة)       : صعوبة الجلوس بعد الفسحة [سلوك متكرر] · يركّز مع المؤقت والمهام القصيرة [تعلّم] · مبدع في التركيب [تميّز] · «ضيق الوقت» سبب متكرر
 *  ريم   (صعوبات تعلم)    : تحسّن القراءة بالحروف الملونة [اتجاه تحسن] · توتر عند المسائل اللفظية [سلوك] · قصّ القصص شفهيًا [تميّز] · «لم أفهم طريقة النشاط» متكرر
 *  عمر   (تأخر نطق)       : ينطق أكثر أثناء اللعب بالسيارات [تميّز دائم] · بطاقات الصور تخفف الإحباط [سلوك] · آخر 3 أنشطة «لم يتم» (لاختبار التنبيه)
 */

export type Status = "done" | "partial" | "not_done";

export const REASONS = {
  time: "ضيق الوقت",
  refused: "الطفل رفض أو لم يتفاعل",
  tired: "الطفل متعب أو مريض",
  unclear: "لم أفهم طريقة النشاط",
  tools: "الأدوات غير متوفرة",
  hard: "النشاط صعب على الطفل",
  family: "ظرف عائلي",
  other: "أخرى",
} as const;

export type SeedActivity = {
  title: string;
  goal: string;
  instructions: string;
  duration_minutes: number;
  youtube_url: string | null;
};

export type SeedResponse = {
  status: Status;
  reasons: string[];
  child_reaction: number | null;
  note: string | null;
};

export type SeedLog = {
  log_date: string;
  learned_today: string;
  behavior_notes: string;
  behavior_score: number;
  strengths_today: string | null;
  teacher_notes: string | null;
  activity: SeedActivity;
  response: SeedResponse | null;
};

export type SeedStudent = {
  key: string;
  profile: {
    full_name: string;
    birth_date: string;
    gender: "male" | "female";
    need_type: string;
    need_level: string;
    communication_mode: string;
    iep_goals: string[];
    strengths: string;
    interests: string;
    triggers: string;
    sensory_notes: string;
    health_notes: string | null;
  };
  parent: { email: string; full_name: string; relation: string };
  logs: SeedLog[];
};

/** حسابات العرض الإدارية: تدخل باسم المستخدم (PLAN-ACCOUNTS 1.1). أولياء الأمور ببريد داخلي فقط. */
export const DEMO_TEACHER = { username: "demo.teacher", full_name: "أ. نورة" };
export const DEMO_ADMIN = { username: "demo.admin", full_name: "أ. منى (مديرة مدرسة العرض)" };
export const DEMO_SCHOOL = { name: "مدرسة العرض", city: "الرياض" };

// ---------------------------------------------------------------------------
// أدوات
// ---------------------------------------------------------------------------

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const clamp = (n: number, lo = 1, hi = 5) => Math.max(lo, Math.min(hi, Math.round(n)));
const yt = (id: string) => `https://www.youtube.com/watch?v=${id}`;

/** 30 يومًا دراسيًا (الأحد–الخميس) تنتهي بآخر يوم دراسي قبل اليوم، حتى يبقى «اليوم» للتوثيق الحي. */
export function schoolDays(count: number, today = new Date()): Date[] {
  const days: Date[] = [];
  const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  while (days.length < count) {
    d.setUTCDate(d.getUTCDate() - 1);
    const wd = d.getUTCDay(); // 0 = الأحد
    if (wd <= 4) days.unshift(new Date(d));
  }
  return days;
}

type Ctx = {
  i: number;            // رقم اليوم 0..29
  n: number;            // عدد الأيام
  weekday: number;      // 0 = الأحد
  progress: number;     // 0..1 عبر الفترة
  r: () => number;
  pick: <T>(arr: readonly T[]) => T;
  chance: (p: number) => boolean;
};

/** استجابة افتراضية بتوزيع ~70% تم، 15% جزئيًا، 15% لم يتم. */
function defaultResponse(ctx: Ctx, opts: { partialReasons: string[]; notDoneReasons: string[]; notes: string[] }): SeedResponse {
  const x = ctx.r();
  if (x < 0.7) {
    return { status: "done", reasons: [], child_reaction: clamp(3 + ctx.r() * 2.4), note: ctx.chance(0.4) ? ctx.pick(opts.notes) : null };
  }
  if (x < 0.85) {
    return { status: "partial", reasons: [ctx.pick(opts.partialReasons)], child_reaction: null, note: ctx.chance(0.5) ? ctx.pick(opts.notes) : null };
  }
  return { status: "not_done", reasons: [ctx.pick(opts.notDoneReasons)], child_reaction: null, note: null };
}

// ---------------------------------------------------------------------------
// الطلاب
// ---------------------------------------------------------------------------

type Spec = Omit<SeedStudent, "logs"> & { seed: number; day: (ctx: Ctx) => Omit<SeedLog, "log_date"> };

const sami: Spec = {
  key: "sami",
  seed: 101,
  profile: {
    full_name: "سامي",
    birth_date: "2019-03-14",
    gender: "male",
    need_type: "توحد",
    need_level: "متوسط",
    communication_mode: "جزئي مع صور (PECS)",
    iep_goals: ["طلب الأشياء ببطاقة صورة أو كلمة", "الجلوس للمهمة 10 دقائق", "تبادل الأدوار في لعبة بسيطة"],
    strengths: "ذاكرة بصرية قوية، يحب ترتيب الأشياء",
    interests: "القطارات، الترامبولين، الأغاني الإيقاعية",
    triggers: "الأصوات العالية المفاجئة، تغيير الروتين دون تمهيد",
    sensory_notes: "يبحث عن الحركة والضغط العميق، يتضايق من ملمس الصلصال",
    health_notes: null,
  },
  parent: { email: "parent1@demo.washeeja", full_name: "أم سامي", relation: "أم" },
  day(ctx) {
    const learned = ctx.pick([
      "تعلّم طلب الماء ببطاقة الصورة دون تذكير",
      "صنّف الألوان الأساسية الأحمر والأزرق والأصفر",
      "رتّب بطاقات تسلسل غسل اليدين من 4 خطوات",
      "عدّ المكعبات حتى 5 بإشارة الإصبع",
      "تعرّف على أسماء 6 حيوانات بالصور",
      "تبادل الدور مع زميله في لعبة رمي الكرة مرتين",
      "استخدم جدول الصور لمعرفة النشاط التالي",
      "أكمل لوحة الأشكال الهندسية الخشبية",
    ]);
    // نمط دائم: يهدأ بعد النشاط الحركي (منذ اليوم الأول، ~45% من الأيام، وفي كل أسبوع)
    const motor = ctx.i % 7 === 0 || ctx.i % 7 === 2 || ctx.i % 7 === 5 || ctx.i === 0;
    // نمط أسبوعي: تراجع التركيز يوم الأحد
    const sunday = ctx.weekday === 0;

    let behavior: string;
    let score: number;
    if (sunday) {
      behavior = ctx.pick([
        "تشتّت واضح في بداية الأسبوع، احتاج تذكيرًا متكررًا للعودة إلى الطاولة",
        "كان مشتتًا صباح الأحد وصعب عليه الانتقال بين الأنشطة",
        "تركيزه أقل من المعتاد في أول يوم بالأسبوع، وأنهى نصف المهام فقط",
      ]);
      score = 2;
    } else {
      behavior = ctx.pick([
        "تجاوب مع التعليمات بشكل جيد معظم الوقت",
        "احتاج تذكيرًا مرتين للجلوس، ثم أكمل العمل",
        "هادئ ومتعاون، وانزعج قليلًا من صوت الجرس",
        "التزم بجدول الصور وانتقل بين الأنشطة بسلاسة",
      ]);
      score = clamp(3.4 + ctx.r() * 1.2);
    }
    if (motor) {
      behavior += ". بعد نشاط القفز على الترامبولين هدأ وجلس للعمل بتركيز أطول";
      if (!sunday) score = clamp(score + 1); // لا نُخفي نمط الأحد
    }

    // تميّز ثابت: المطابقة البصرية
    const visual = ctx.i % 3 !== 1;
    const strengths = visual
      ? ctx.pick([
          "أنهى مطابقة الصور المتشابهة بسرعة ودقة دون أخطاء",
          "برع في مطابقة الأشكال مع ظلالها وأنهاها قبل زملائه",
          "طابق بطاقات الحيوانات مع صورها بدقة لافتة",
        ])
      : ctx.chance(0.5)
        ? "رتّب أدواته في مكانها بعد النشاط دون طلب"
        : null;

    const activity = ctx.pick<SeedActivity>([
      {
        title: "مطابقة الجوارب",
        goal: "تقوية المطابقة البصرية والانتباه",
        instructions: "ضعوا 4 أزواج من الجوارب مختلطة\nاطلبوا من سامي إيجاد كل زوج\nامدحوه عند كل مطابقة صحيحة",
        duration_minutes: 10,
        youtube_url: null,
      },
      {
        title: "رأسي وكتفاي — حركة وأنشودة",
        goal: "التقليد الحركي ومعرفة أجزاء الجسم",
        instructions: "شغّلوا الأنشودة\nقفوا أمامه وقلّدوا الحركات معًا\nكرروا مرتين مع إبطاء السرعة",
        duration_minutes: 8,
        youtube_url: yt("WX8HmogNyCY"),
      },
      {
        title: "طلب الطعام بالبطاقة",
        goal: "التواصل الوظيفي بالصور",
        instructions: "ضعوا بطاقة صورة البسكويت على الطاولة\nانتظروا أن يناولكم البطاقة\nأعطوه قطعة فور تسليم البطاقة",
        duration_minutes: 10,
        youtube_url: null,
      },
      {
        title: "قفز ثم مهمة قصيرة",
        goal: "تنظيم الجسم قبل مهمة الجلوس",
        instructions: "دعوه يقفز 20 قفزة أو يلعب حركيًا 3 دقائق\nبعدها اجلسوا معه لمهمة تصنيف ألوان قصيرة\nأنهوا بلعبته المفضلة",
        duration_minutes: 12,
        youtube_url: null,
      },
    ]);

    return {
      learned_today: learned,
      behavior_notes: behavior,
      behavior_score: score,
      strengths_today: strengths,
      teacher_notes: ctx.chance(0.3)
        ? ctx.pick(["نقترح تمهيد يوم الأحد بجدول صور في البيت مساء الخميس", "شكرًا على إرسال بطاقات الصور الجديدة", "سامي يستمتع كثيرًا بأنشودة القطار"])
        : null,
      activity,
      response: defaultResponse(ctx, {
        partialReasons: [REASONS.refused, REASONS.time],
        notDoneReasons: [REASONS.tired, REASONS.family, REASONS.refused],
        notes: ["أحب النشاط وطلب تكراره", "تفاعل أكثر بعد أن قفز قليلًا", "استغرق وقتًا ليبدأ لكنه أكمل"],
      }),
    };
  },
};

const layan: Spec = {
  key: "layan",
  seed: 202,
  profile: {
    full_name: "ليان",
    birth_date: "2018-09-02",
    gender: "female",
    need_type: "متلازمة داون",
    need_level: "بسيط",
    communication_mode: "لفظي بجمل قصيرة",
    iep_goals: ["القص على خط مستقيم", "مسك القلم بالقبضة الثلاثية", "تسمية 10 ألوان وأشكال"],
    strengths: "اجتماعية ومحبة، تحب الموسيقى والتقليد",
    interests: "الأناشيد، الدمى، التلوين",
    triggers: "الاستعجال، المهام الطويلة دون استراحة",
    sensory_notes: "ضعف في قوة القبضة، تحب الملمس الناعم",
    health_notes: "متابعة دورية للغدة الدرقية (حسب إفادة الأسرة)",
  },
  parent: { email: "parent2@demo.washeeja", full_name: "أبو ليان", relation: "أب" },
  day(ctx) {
    // اتجاه تحسن في المهارات الدقيقة: النص يتطور مع التقدم
    const stage = ctx.progress < 0.33 ? 0 : ctx.progress < 0.66 ? 1 : 2;
    const fine = [
      ["احتاجت مساعدة كاملة لمسك المقص وفتحه وإغلاقه", "مسكت القلم بقبضة كاملة ولوّنت خارج الحدود غالبًا"],
      ["قصّت ورقة بمساعدة جزئية، ونجحت في 3 قصّات متتالية", "بدأت تمسك القلم بثلاثة أصابع مع تذكير"],
      ["قصّت على الخط المستقيم باستقلالية تقريبًا", "لوّنت داخل الحدود معظم الرسمة بقبضة ثلاثية صحيحة"],
    ][stage];
    const learned = ctx.chance(0.6)
      ? ctx.pick(fine)
      : ctx.pick([
          "سمّت 4 ألوان من خلال أنشودة الألوان",
          "تعلّمت أيام الأسبوع بالغناء مع المجموعة",
          "عدّت حتى 10 مع أنشودة البطات الخمس",
          "ميّزت المربع والدائرة والمثلث",
        ]);

    const song = ctx.i % 4 !== 3; // تميز دائم: التعلم بالأناشيد
    const strengths = song
      ? ctx.pick([
          "حفظت كلمات الأنشودة الجديدة ورددتها كاملة",
          "تذكرت الأرقام بسرعة عندما ربطناها بلحن",
          "قادت زميلاتها في ترديد أنشودة الصباح بثقة",
          "تفاعلت بحماس مع الأنشودة وتعلمت منها اسم اللون الجديد",
        ])
      : null;

    const baseScore = 3.3 + ctx.progress * 1.3;
    const behavior = ctx.pick([
      "مبتسمة ومتعاونة طوال اليوم",
      "تعبت قليلًا بعد النشاط الطويل واحتاجت استراحة قصيرة",
      "اندمجت مع زميلاتها وشاركت الألعاب",
      "رفضت النشاط في البداية ثم شاركت عندما غنّينا",
    ]);

    const activity = ctx.pick<SeedActivity>([
      {
        title: "قص شرائط ملونة",
        goal: "تقوية عضلات اليد والقص على خط",
        instructions: "ارسموا خطوطًا مستقيمة عريضة على ورق ملون\nساعدوها على مسك المقص الآمن\nاتركوها تقص شريطًا كاملًا وحدها",
        duration_minutes: 10,
        youtube_url: null,
      },
      {
        title: "أنشودة البطات الخمس والعد",
        goal: "العد حتى 5 بالغناء",
        instructions: "شغّلوا الأنشودة\nاستخدموا 5 أصابع أو 5 ألعاب\nأنقصوا واحدًا مع كل مقطع",
        duration_minutes: 8,
        youtube_url: yt("pZw9veQ76fo"),
      },
      {
        title: "التقاط الحبوب بالملقط",
        goal: "تقوية القبضة الدقيقة",
        instructions: "ضعوا حبات فول في وعاء\nاطلبوا نقلها بملقط الغسيل إلى وعاء آخر\nعدّوا الحبات معًا في النهاية",
        duration_minutes: 10,
        youtube_url: null,
      },
      {
        title: "إذا كنت سعيدًا — تقليد المشاعر",
        goal: "التقليد والتعبير عن المشاعر",
        instructions: "شغّلوا الأنشودة\nقلّدوا التصفيق والدبدبة معها\nاسألوها عن شعورها في النهاية",
        duration_minutes: 7,
        youtube_url: yt("l4WNrvVjiTw"),
      },
    ]);

    // التزام أسري عالٍ
    const x = ctx.r();
    const response: SeedResponse =
      x < 0.85
        ? { status: "done", reasons: [], child_reaction: clamp(3.8 + ctx.r() * 1.5), note: ctx.chance(0.5) ? ctx.pick(["غنّت معنا طوال النشاط", "طلبت إعادة الأنشودة ثلاث مرات", "قصّت وحدها وكانت فخورة جدًا"]) : null }
        : x < 0.95
          ? { status: "partial", reasons: [REASONS.tired], child_reaction: null, note: null }
          : { status: "not_done", reasons: [REASONS.family], child_reaction: null, note: null };

    return {
      learned_today: learned,
      behavior_notes: behavior,
      behavior_score: clamp(baseScore + (ctx.r() - 0.5)),
      strengths_today: strengths,
      teacher_notes: ctx.chance(0.25) ? ctx.pick(["ليان تتحسن في القص بشكل ملحوظ، استمروا!", "نرجو إرسال المقص الآمن الخاص بها"]) : null,
      activity,
      response,
    };
  },
};

const yousef: Spec = {
  key: "yousef",
  seed: 303,
  profile: {
    full_name: "يوسف",
    birth_date: "2017-06-21",
    gender: "male",
    need_type: "فرط حركة وتشتت انتباه",
    need_level: "متوسط",
    communication_mode: "لفظي",
    iep_goals: ["إنهاء مهمة من 5 دقائق دون مقاطعة", "انتظار الدور", "تنظيم أدواته في الحقيبة"],
    strengths: "ذكي وفضولي، ماهر في التركيب والبناء",
    interests: "المكعبات، الألغاز، كرة القدم",
    triggers: "المهام الطويلة، الانتظار، الفوضى الصوتية",
    sensory_notes: "يحتاج حركة متكررة، يستفيد من الكرة المطاطية للجلوس",
    health_notes: null,
  },
  parent: { email: "parent3@demo.washeeja", full_name: "أم يوسف", relation: "أم" },
  day(ctx) {
    const recess = ctx.i % 5 === 1 || ctx.i % 5 === 3; // ~40%: صعوبة بعد الفسحة
    const timer = ctx.i % 3 === 0; // التركيز مع المؤقت
    let behavior = ctx.pick([
      "نشيط جدًا، قاطع زملاءه مرتين لكنه اعتذر",
      "انتظر دوره في اللعبة بتذكير واحد",
      "متحمس ومشارك، يحتاج تذكيرًا بالجلوس",
      "يوم جيد، التزم بقواعد الصف معظم الوقت",
    ]);
    let score = clamp(3 + ctx.r() * 1.4);
    if (recess) {
      behavior += ". بعد الفسحة صعُب عليه الجلوس والعودة للمهمة لنحو 10 دقائق";
      score = clamp(score - 1);
    }
    const learned = timer
      ? ctx.pick([
          "عند استخدام المؤقت (5 دقائق) أنهى ورقة الجمع كاملة",
          "قسّمنا المهمة إلى 3 أجزاء قصيرة مع المؤقت فأنهاها دون مقاطعة",
          "ركّز على نشاط الحروف حتى رنّ المؤقت ثم أخذ استراحة حركية",
        ])
      : ctx.pick([
          "جمع أعدادًا حتى 10 باستخدام المكعبات",
          "كتب اسمه بحروف واضحة",
          "رتّب قصة مصورة من 4 مشاهد",
          "تعلّم قاعدة رفع اليد قبل الكلام",
        ]);
    const strengths = ctx.i % 2 === 0
      ? ctx.pick([
          "أبدع في تركيب المكعبات وبنى جسرًا متوازنًا",
          "حل لغز 24 قطعة بسرعة لافتة",
          "صمم بالمكعبات نموذج ملعب كرة وشرحه لزملائه",
        ])
      : null;

    const activity = ctx.pick<SeedActivity>([
      {
        title: "مهمة المؤقت",
        goal: "إنهاء مهمة قصيرة دون مقاطعة",
        instructions: "اضبطوا مؤقتًا على 5 دقائق\nاطلبوا منه ترتيب ألعابه قبل أن يرنّ\nاحتفلوا معه عند النجاح",
        duration_minutes: 5,
        youtube_url: null,
      },
      {
        title: "العد حتى 100 بالحركة",
        goal: "العد مع تفريغ الطاقة",
        instructions: "شغّلوا الفيديو\nتحركوا معه مع كل عشرة\nتوقفوا عند 50 إن تعب",
        duration_minutes: 10,
        youtube_url: yt("0TgLtF3PMOc"),
      },
      {
        title: "بناء برج بالتعليمات",
        goal: "اتباع تعليمات من خطوتين",
        instructions: "أعطوه تعليمتين متتاليتين (ضع الأحمر ثم الأزرق)\nزيدوا الطول تدريجيًا\nاطلبوا منه أن يعطيكم تعليمات بدوره",
        duration_minutes: 10,
        youtube_url: null,
      },
    ]);

    // «ضيق الوقت» سبب متكرر للتنفيذ الجزئي
    const x = ctx.r();
    const response: SeedResponse =
      x < 0.75
        ? { status: "done", reasons: [], child_reaction: clamp(3 + ctx.r() * 2), note: ctx.chance(0.4) ? ctx.pick(["المؤقت ساعده كثيرًا", "أنهى بسرعة وطلب المزيد"]) : null }
        : x < 0.88
          ? { status: "partial", reasons: [REASONS.time], child_reaction: null, note: ctx.chance(0.5) ? "اليوم كان مزدحمًا بالواجبات" : null }
          : { status: "not_done", reasons: [ctx.pick([REASONS.time, REASONS.refused])], child_reaction: null, note: null };

    return {
      learned_today: learned,
      behavior_notes: behavior,
      behavior_score: score,
      strengths_today: strengths,
      teacher_notes: ctx.chance(0.25) ? ctx.pick(["نجرب في المركز استراحة حركية قبل كل مهمة", "يوسف يستجيب جيدًا للمؤقت المرئي"]) : null,
      activity,
      response,
    };
  },
};

const reem: Spec = {
  key: "reem",
  seed: 404,
  profile: {
    full_name: "ريم",
    birth_date: "2016-11-08",
    gender: "female",
    need_type: "صعوبات تعلم",
    need_level: "بسيط",
    communication_mode: "لفظي",
    iep_goals: ["قراءة كلمات من 3 حروف", "التمييز بين الحروف المتشابهة (ب ت ث)", "حل مسائل جمع لفظية بسيطة"],
    strengths: "خيال واسع، تروي القصص بطلاقة",
    interests: "الرسم، القصص المصورة، القطط",
    triggers: "القراءة الجهرية أمام المجموعة، ضيق الوقت في الاختبار",
    sensory_notes: "لا شيء لافت",
    health_notes: null,
  },
  parent: { email: "parent4@demo.washeeja", full_name: "أم ريم", relation: "أم" },
  day(ctx) {
    const stage = ctx.progress < 0.4 ? 0 : ctx.progress < 0.75 ? 1 : 2;
    const reading = [
      "قرأت كلمتين من 3 حروف بمساعدة الحروف الملونة",
      "قرأت 5 كلمات بالحروف الملونة، وخلطت بين ب و ت مرة واحدة",
      "قرأت جملة قصيرة كاملة بالحروف الملونة دون مساعدة",
    ][stage];
    const learned = ctx.chance(0.55)
      ? reading
      : ctx.pick(["ميّزت بين ب ت ث بالنقاط الملونة", "جمعت أعدادًا حتى 10 بالرسم", "كتبت 3 كلمات إملائيًا بشكل صحيح", "رتّبت حروف كلمة (قطة)"]);
    const wordProblem = ctx.i % 4 === 1;
    const behavior = wordProblem
      ? ctx.pick([
          "توترت عند المسائل اللفظية وقالت إنها لا تستطيع، فهدأت عندما رسمنا المسألة",
          "قلقت من المسألة اللفظية وبكت قليلًا، ثم حلّتها بالرسم",
        ])
      : ctx.pick(["هادئة ومجتهدة", "متحمسة لنشاط القراءة بالألوان", "شاركت في النقاش بثقة", "خجلت من القراءة الجهرية لكنها قرأت لي وحدي"]);
    const score = wordProblem ? 2 : clamp(3.3 + stage * 0.4 + ctx.r() * 0.8);
    const strengths = ctx.i % 3 === 0
      ? ctx.pick(["روت قصة من خيالها عن قطة ضائعة بتسلسل رائع", "رسمت قصة من 3 مشاهد ورَوَتها لزميلاتها", "أعادت سرد القصة المقروءة بتفاصيل دقيقة"])
      : null;

    const activity = ctx.pick<SeedActivity>([
      {
        title: "صيد الحروف الملونة",
        goal: "تمييز الحروف المتشابهة",
        instructions: "اكتبوا ب ت ث بألوان مختلفة على بطاقات\nاخلطوها واطلبوا منها التقاط حرف معين\nثم تكوين كلمة منها",
        duration_minutes: 10,
        youtube_url: null,
      },
      {
        title: "أنشودة أصوات الحروف",
        goal: "ربط الحرف بصوته",
        instructions: "شغّلوا الفيديو\nتوقفوا عند كل حرف ورددوه\nابحثوا عن شيء في البيت يبدأ به",
        duration_minutes: 10,
        youtube_url: yt("BELlZKpi1Zs"),
      },
      {
        title: "مسألة بالرسم",
        goal: "فهم المسائل اللفظية بالرسم",
        instructions: "اقرؤوا المسألة بصوت هادئ\nارسموا معها عناصر المسألة\nعدّوا الرسومات للوصول للحل",
        duration_minutes: 12,
        youtube_url: null,
      },
    ]);

    // «لم أفهم طريقة النشاط» متكرر، خصوصًا مع نشاط المسائل
    const unclear = activity.title === "مسألة بالرسم" && ctx.chance(0.7);
    const response: SeedResponse = unclear
      ? { status: ctx.chance(0.5) ? "partial" : "not_done", reasons: [REASONS.unclear], child_reaction: null, note: "لم أعرف كيف أرسم المسألة معها" }
      : defaultResponse(ctx, {
          partialReasons: [REASONS.time, REASONS.hard],
          notDoneReasons: [REASONS.tired, REASONS.tools],
          notes: ["قرأت معي بحماس", "أحبت الحروف الملونة", "روت لي قصة بعد النشاط"],
        });

    return {
      learned_today: learned,
      behavior_notes: behavior,
      behavior_score: score,
      strengths_today: strengths,
      teacher_notes: ctx.chance(0.25) ? ctx.pick(["تقدم ريم في القراءة مشجع جدًا", "نرجو تجنب القراءة الجهرية أمام الضيوف حاليًا"]) : null,
      activity,
      response,
    };
  },
};

const omar: Spec = {
  key: "omar",
  seed: 505,
  profile: {
    full_name: "عمر",
    birth_date: "2020-01-30",
    gender: "male",
    need_type: "تأخر نطق",
    need_level: "متوسط",
    communication_mode: "إشارات وكلمات مفردة",
    iep_goals: ["استخدام 30 كلمة وظيفية", "تركيب كلمتين معًا", "تسمية الأشياء المألوفة"],
    strengths: "فهمه أعلى من تعبيره، يقلد الأصوات",
    interests: "السيارات، الحافلات، الكرة",
    triggers: "عدم فهم الآخرين لطلبه",
    sensory_notes: "يحب الأصوات الميكانيكية",
    health_notes: null,
  },
  parent: { email: "parent5@demo.washeeja", full_name: "أبو عمر", relation: "أب" },
  day(ctx) {
    const words = 6 + Math.round(ctx.progress * 14); // اتجاه: عدد الكلمات يزيد
    const cars = ctx.i % 5 !== 2; // تميز دائم: ينطق أكثر مع السيارات
    const learned = ctx.pick([
      `استخدم ${words} كلمات وظيفية خلال اليوم`,
      "قلّد أصوات الحيوانات الخمسة",
      "أشار وسمّى أجزاء الوجه",
      `ركّب كلمتين معًا مرة واحدة: (سيارة كبيرة)`,
    ]);
    const frustrated = ctx.i % 4 === 2;
    const behavior = frustrated
      ? "انزعج وبكى عندما لم نفهم طلبه، وهدأ فور أن أعطيناه بطاقات الصور ليشير"
      : ctx.pick(["هادئ ومتعاون", "فرح ونشيط ويحاول الكلام كثيرًا", "خجول في البداية ثم اندمج"]);
    const strengths = cars
      ? ctx.pick([
          "نطق كلمة (سيارة) و(باب) أثناء اللعب بالسيارات",
          "قال (حافلة، تمشي) وهو يحرك الحافلة اللعبة",
          "أثناء اللعب بالسيارات سمّى 4 ألوان لأول مرة",
        ])
      : null;

    const activity = ctx.pick<SeedActivity>([
      {
        title: "عجلات الحافلة",
        goal: "تقليد الكلمات والحركات",
        instructions: "شغّلوا الأنشودة\nقلّدوا حركة العجلات والأبواب\nتوقفوا واتركوه يكمل الكلمة",
        duration_minutes: 8,
        youtube_url: yt("e_04ZrNroTo"),
      },
      {
        title: "مرآب السيارات",
        goal: "تسمية الألوان والأفعال",
        instructions: "اصفّوا سياراته\nاسألوه: أي سيارة تريد؟\nانتظروا الكلمة قبل أن تعطوه إياها",
        duration_minutes: 10,
        youtube_url: null,
      },
      {
        title: "صندوق الأشياء",
        goal: "تسمية أشياء البيت",
        instructions: "ضعوا 5 أشياء مألوفة في صندوق\nأخرجوا واحدًا وسمّوه ببطء\nشجعوه على تكرار الاسم",
        duration_minutes: 10,
        youtube_url: null,
      },
    ]);

    // آخر 3 أنشطة «لم يتم» (لاختبار القاعدة الثابتة)
    const lastThree = ctx.i >= ctx.n - 3;
    const response: SeedResponse = lastThree
      ? { status: "not_done", reasons: [ctx.pick([REASONS.tired, REASONS.family])], child_reaction: null, note: ctx.i === ctx.n - 1 ? "عمر مصاب بنزلة برد هذه الأيام" : null }
      : defaultResponse(ctx, {
          partialReasons: [REASONS.refused, REASONS.time],
          notDoneReasons: [REASONS.family, REASONS.tired],
          notes: ["قال (سيارة) ثلاث مرات!", "أحب أنشودة الحافلة جدًا"],
        });

    return {
      learned_today: learned,
      behavior_notes: behavior,
      behavior_score: frustrated ? 2 : clamp(3.4 + ctx.r() * 1.3),
      strengths_today: strengths,
      teacher_notes: ctx.chance(0.25) ? ctx.pick(["ننصح بانتظار كلمته قبل تلبية الطلب", "عمر يحب السيارات، استغلوها في الكلام"]) : null,
      activity,
      response,
    };
  },
};

// ---------------------------------------------------------------------------

export function generateSeed(days = 30, today = new Date()): SeedStudent[] {
  const dates = schoolDays(days, today);
  return [sami, layan, yousef, reem, omar].map((spec) => {
    const r = mulberry32(spec.seed);
    const logs = dates.map((date, i): SeedLog => {
      const ctx: Ctx = {
        i,
        n: dates.length,
        weekday: date.getUTCDay(),
        progress: dates.length > 1 ? i / (dates.length - 1) : 1,
        r,
        pick: (arr) => arr[Math.floor(r() * arr.length)],
        chance: (p) => r() < p,
      };
      return { log_date: iso(date), ...spec.day(ctx) };
    });
    // آخر نشاط لسامي يبقى بلا استجابة ليجربها ولي الأمر في العرض
    if (spec.key === "sami") logs[logs.length - 1].response = null;
    const { profile, parent, key } = spec;
    return { key, profile: { ...profile }, parent, logs };
  });
}
