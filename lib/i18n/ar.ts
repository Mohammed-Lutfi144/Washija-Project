import type { Step, StepTool, Trigger, WaitReason, HandReason } from "../agent/core";
import type { Answer, Change } from "../agent/rules";
import type { InterventionStatus, ObservationEnvironment, ObservationStatus, PromptType } from "../contracts/agent";
import type { OutcomeReason } from "../skills/outcome";

type D = Step["data"];
const env = { school: "المدرسة", home: "البيت" } as Record<ObservationEnvironment, string>;
const pct = (v: D[string]) => (v === null || v === undefined ? "لا قياس" : `${v}%`);
const changes: Record<Change, string> = { reduce_noise: "خفض صوت التلفاز والأجهزة", help_card: "وضع بطاقة تذكير أو وسيلة تواصل قريبة", same_activity: "استخدام النشاط نفسه في المدرسة والبيت" };
const waits: Record<WaitReason, string> = { insufficient: "نحتاج ملاحظات إضافية", goal_reached: "تحقق الهدف في المكانين", small_gap: "الأداء متقارب، لا حاجة إلى تجربة", open_plan: "توجد خطة مفتوحة", question_pending: "بانتظار إجابة الأسرة" };
const hands: Record<HandReason, string> = { concern: "ملاحظة تستدعي انتباه المعلمة", no_options: "لا يوجد تغيير آخر مسموح", rejections: "رُفض اقتراحان هذا الأسبوع", model: "الوكيل يطلب حكم المعلمة", trial_ended: "انتهت التجربة دون ملاحظات كافية للحكم" };
const verdicts = { sustain: "التثبيت والمتابعة", review: "تحتاج مراجعة" };

function stepText(tool: StepTool, d: D): { input: string; result: string } {
  switch (tool) {
    case "read_totals": return { input: "مجاميع الأسبوع دون نصوص", result: d.error ? "تعذّرت القراءة" : `المدرسة ${d.school_n} فرص، البيت ${d.home_n}` };
    case "load_memory": return { input: "الأسئلة والتجارب السابقة", result: d.error ? "تعذّرت القراءة" : `${d.trials} تجارب سابقة، ${d.question === "answered" ? "إجابة محفوظة" : d.question === "pending" ? "سؤال مفتوح" : "لا سؤال سابق"}` };
    case "calculate_gap": return { input: `المدرسة ${pct(d.school)} · البيت ${pct(d.home)}`, result: d.points === null ? "لا يمكن حساب الفارق" : `الفارق ${d.points} نقطة${d.enough ? "" : "، والبيانات غير كافية"}` };
    case "scan_note": return { input: `${d.notes} ملاحظة نصية`, result: d.concern ? "إشارة قلق: تُحال للمعلمة" : d.withheld ? "نص مشبوه حُجب عن النموذج" : "لا إشارة قلق" };
    case "search_knowledge": return { input: "إرشادات لهذه المهارة", result: d.hits ? `${d.hits} مراجع` : "لا مراجع" };
    case "ask_model": return { input: d.attempt ? `المحاولة ${d.attempt}` : "النموذج", result: ({ ok: "وصل اقتراح منظم", timeout: "تجاوز المهلة", quota: "نفدت الحصة", unavailable: "غير متاح، تعمل القواعد" } as Record<string, string>)[String(d.outcome)] ?? "خطأ في الخدمة" };
    case "check_output": return { input: "قواعد السلامة والتغييرات المسموحة", result: d.passed ? "مقبول" : "رفضه الخادم" };
    case "compare_trial": return { input: "قبل التجربة وبعدها لكل مكان", result: `${env[d.target as ObservationEnvironment]} من ${d.target_before}% إلى ${d.target_after}%، والمكان الآخر من ${d.other_before}% إلى ${d.other_after}%` };
    case "decide": return { input: "كل ما سبق", result:
      d.kind === "ask" ? "يسأل الأسرة سؤالًا واحدًا" : d.kind === "propose" ? `يقترح: ${changes[d.detail as Change]}` : d.kind === "wait" ? waits[d.detail as WaitReason]
        : d.kind === "hand" ? `يحيل للمعلمة: ${hands[d.detail as HandReason]}` : verdicts[d.detail as "sustain" | "review"] };
  }
}

export const ar = {
  appName: "وَشيجة", language: "English", languageLabel: "Switch to English", signOut: "خروج", back: "رجوع", cancel: "إلغاء", optional: "اختياري",
  nav: { today: "اليوم", history: "التقارير السابقة", assistant: "المساعد", progress: "التطور", label: "تنقل ولي الأمر" },
  fictional: "بيانات خيالية للعرض", simulated: "محاكاة · بيانات اصطناعية",
  env, changes, verdicts,
  answers: { tv_on: "يوجد صوت تلفاز أو أجهزة", busy: "يوجد أشخاص كثيرون أو حديث", quiet: "المكان هادئ", unsure: "لست متأكدًا" } as Record<Answer, string>,
  needs: {} as Record<string, string>,
  choose: {
    title: "المهارة المستهدفة", hint: "مهارة واحدة يتابعها الوكيل في المدرسة والبيت.", link: "تعديل المهارة والهدف", assign: "اختاري المهارة", none: "لم تُختر مهارة لهذا الطالب بعد.",
    skill: "ما المهارة؟", custom: "مهارة أخرى", customHint: "اكتبيها بنفسك.", name: "اسم المهارة", nameHint: "مثال: غسل اليدين", definition: "متى نحسبها ناجحة؟", definitionHint: "سلوك يمكن رؤيته وعدّه، ومتى يحدث", noNames: "لا تكتبي اسم الطفل. يظهر النص للأسرة كما كتبته.",
    goal: "الهدف", goalHint: "نسبة المرات التي يستخدم فيها المهارة وحده، في كل مكان.", goalIs: (n: number) => `الهدف ${n}% في المكانين`,
    places: "أين نلاحظها؟", placesHint: "يحتاج الوكيل إلى ملاحظات من المدرسة والبيت ليقارن بينهما.", schoolPlace: "في المدرسة", homePlace: "في البيت", schoolHints: ["ركن اللعب", "الصف", "الساحة"], homeHints: ["غرفة الجلوس", "غرفته", "المطبخ"],
    replaces: "تبدأ المهارة الجديدة بقياس جديد، ويُغلق السؤال أو المسودة المفتوحة. تبقى الملاحظات السابقة محفوظة.", openPlan: "توجد خطة مع الأسرة لهذه المهارة. أكملوها أو أوقفوها أولًا. يمكنك تعديل الهدف والأماكن الآن.", save: "حفظ",
  },
  demo: {
    title: "وكيل تعميم المهارات", subtitle: "طفل يطلب المساعدة وحده في المدرسة، ولا يفعل ذلك في البيت. يلاحظ الوكيل الفارق، ويسأل الأسرة، ويقترح تغييرًا واحدًا، ولا يبدأ شيء قبل موافقة الطرفين.",
    teacher: "ادخل كمعلمة", parent: "ادخل كأسرة", entering: "جارٍ الدخول…", note: "كل الأسماء والأرقام هنا خيالية.",
  },
  status: {
    draft: "بانتظار موافقة المعلمة", teacher_approved: "بانتظار موافقة الأسرة", family_accepted: "وافق الطرفان", active: "تجربة نشطة",
    rejected: "مرفوضة", revision_requested: "الأسرة تطلب تعديلًا", completed: "مكتملة",
  } as Record<InterventionStatus, string>,
  run: {
    title: "خطوات الوكيل", live: "يعمل الآن", trigger: "المحفّز", decision: "القرار", empty: "لم يعمل الوكيل لهذه المهارة بعد.", history: "تشغيلات سابقة",
    triggers: { observation: "ملاحظة جديدة", teacher_request: "طلب المعلمة", family_answer: "إجابة الأسرة", no_reply: "لم ترد الأسرة", plan_rejected: "رفض الاقتراح", review_due: "حان موعد المراجعة", trial_ended: "انتهت مدة التجربة", scheduled: "فحص مجدول" } as Record<Trigger | "scheduled", string>,
    statuses: { running: "يعمل", question: "بانتظار الأسرة", answered: "أجابت الأسرة", drafted: "بانتظار الموافقة", no_action: "لا إجراء", handed: "أُحيل للمعلمة", reviewed: "اكتملت المراجعة", closed: "أُغلق", failed: "توقف" },
    sources: { gemini: "Gemini", mock: "محاكاة نموذج", fallback: "بديل بالقواعد", rules: "قواعد" },
    tools: { read_totals: "قراءة القياس", load_memory: "استرجاع الذاكرة", calculate_gap: "حساب الفارق", scan_note: "فحص الملاحظات", search_knowledge: "البحث في المعرفة", ask_model: "استشارة النموذج", check_output: "فحص المخرج", compare_trial: "مقارنة التجربة", decide: "اتخاذ القرار" } as Record<StepTool, string>,
    total: (ms: number, calls: number) => `${(ms / 1000).toFixed(1)} ثانية · ${calls} استدعاء للنموذج`,
    ms: (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)} ث` : `${n} م.ث`), stepText,
  },
  gap: {
    title: "الأداء المستقل هذا الأسبوع", trialTitle: "الأداء المستقل خلال التجربة", none: "لا يوجد قياس", of: (a: number, b: number) => `${a} من ${b}`,
    need: (where: string, n: number, d: number) => `نحتاج ملاحظات إضافية من ${where} (${n} فرص في ${d} أيام على الأقل لكل مكان).`, and: " و",
    equal: "الأداء متساوٍ في المكانين", points: (n: number, e: ObservationEnvironment) => `الفارق ${n} نقطة لصالح ${env[e]}`,
    forecast: (list: string) => `تقدير الأسبوع القادم إن بقيت الظروف كما هي: ${list}.`, twoWeeks: "خلال أسبوعين",
  },
  outcome: {
    title: "نتيجة التجربة", before: "قبل التجربة", after: "خلال التجربة", period: (a: string, b: string) => `فترة المتابعة من ${a} إلى ${b}`,
    text: (r: OutcomeReason, e: ObservationEnvironment) => {
      const other = e === "home" ? "الصف" : "البيت";
      return ({
        target_rose: `ارتفعت الاستقلالية في ${env[e]} خلال فترة التجربة. نقترح التثبيت والمتابعة، وقد تكون هناك عوامل أخرى أسهمت في ذلك.`,
        other_dropped: `انخفضت الاستقلالية في المكان الآخر. راجعوا ما تغيّر في ${other} قبل أي خطوة جديدة.`,
        other_dropped_target_rose: `ارتفعت الاستقلالية في ${env[e]}، لكنها انخفضت في المكان الآخر. راجعوا ما تغيّر في ${other} قبل أي خطوة جديدة.`,
        no_clear_rise: `لم يظهر ارتفاع واضح في ${env[e]}. راجعوا الخطة معًا واختاروا تغييرًا آخر.`,
      })[r];
    },
  },
  plan: {
    change: "التغيير الوحيد", step: "الخطوة", hypothesis: "فرضية نختبرها", review: "المراجعة", reviewAfter: (n: number) => `بعد ${n} أيام من بدء التجربة`, references: "مراجع",
    evidence: "الدليل", question: "سؤال الأسرة", answer: "الإجابة", noReply: "لم ترد الأسرة", familyNote: "ملاحظة الأسرة",
    stop: "إيقاف التجربة", confirmStop: "تأكيد الإيقاف", approve: "موافقة وإرسال للأسرة", reject: "رفض", edit: "تعديل", start: "ابدأ التجربة", save: "حفظ التعديل", confirmReject: "تأكيد الرفض", reason: "السبب", rejectHint: "يقرأ الوكيل السبب ليقترح بديلًا.",
    editHint: "يعيد الحفظ الخطة مسودة، ويلزم موافقة الطرفين من جديد.", requested: (n: string | null) => `طلب الأسرة: ${n ?? "دون تفاصيل"}. عدّلي الخطة ثم وافقي عليها من جديد.`,
    waitingFamily: "أُرسلت الخطة للأسرة. لا تبدأ التجربة قبل موافقتها.",
  },
  teacher: {
    title: "ماذا فعل الوكيل اليوم", none: "لم يعمل الوكيل اليوم بعد. يبدأ تلقائيًا عند تسجيل ملاحظة.", approvals: "صندوق الموافقات", noApprovals: "لا شيء بانتظار موافقتك.",
    attention: "يحتاج انتباهك", students: "الطلاب والمهارات", open: "افتح", runs: "تشغيلات", questions: "أسئلة للأسر", pending: "بانتظارك", runsList: "تشغيلات اليوم", noStudents: "أضيفي طلابك أولًا.",
    agent: "وكيل تعميم المهارة", waiting: "وصل السؤال إلى الأسرة. يكمل الوكيل تلقائيًا بعد إجابتها.", analyze: "شغّل الوكيل الآن", reviewed: "راجعت الملاحظة، تابع", working: "الوكيل يعمل…",
    idle: "يعمل الوكيل تلقائيًا بعد كل ملاحظة.", handed: hands, waits,
    demo: "وضع العرض", scan: "شغّل الفحص المجدول", scanHint: "يعمل تلقائيًا مرة كل يوم دون فتح أي صفحة.", scanned: (n: number, ran: number) => `فُحصت ${n} مهارات، وعمل الوكيل في ${ran}.`,
    due: { family_answer: "إجابة بانتظار المتابعة", no_reply: "لم ترد الأسرة منذ ثلاثة أيام", review_due: "حان موعد المراجعة", trial_ended: "انتهت مدة التجربة" }, dueNote: (d: string) => `${d}. يكملها الفحص المجدول القادم.`, silence: "ثلاثة أيام دون رد",
    advance: "وضع العرض · تقديم الزمن", improved: "الأسبوع التالي: يرتفع البيت", dropped: "الأسبوع التالي: تنخفض المدرسة",
    link: "وكيل تعميم المهارات", linkHint: "التشغيلات والموافقات", record: "سجّل ملاحظة اليوم",
  },
  family: {
    title: "مهارة نتابعها معًا", hello: (n: string) => `أهلًا ${n}`, question: "سؤال واحد لكم", note: "تفاصيل تودّون إضافتها", noteHint: "تقرؤها المعلمة والوكيل.", thanks: "شكرًا لكم. وصلت إجابتكم إلى المعلمة، وتظهر الخطوة التالية هنا.",
    yourAnswer: "إجابتكم", plan: "تجربة صغيرة لهذا الأسبوع", accept: "نوافق على التجربة", revise: "نطلب تعديلًا", reject: "لا نوافق", reviseLabel: "ما الذي تودّون تعديله؟", send: "إرسال الطلب", confirmReject: "تأكيد الرفض",
    statuses: { teacher_approved: "بانتظار موافقتكم", family_accepted: "وافقتم · بانتظار بدء المعلمة", active: "تجربة نشطة", revision_requested: "أرسلنا طلب التعديل للمعلمة" } as Partial<Record<InterventionStatus, string>>,
    none: "لا توجد مهارة للمتابعة الآن.", link: "مهارة نتابعها معًا", linkQuestion: "لديكم سؤال واحد من المعلمة", linkPlan: "خطة بانتظار موافقتكم", linkOpen: "سجّلوا ملاحظة وتابعوا التقدم", children: "اختيار الطفل",
  },
  observe: {
    last: (d: string) => `آخر ملاحظة سجّلتها · ${d}`, context: "النشاط", contextHint: "مثال: اللعب بالمكعبات", note: "ملاحظة خاصة بك (اختياري)", save: "حفظ الملاحظة", saving: "جارٍ الحفظ…",
    prompt: "نوع التلميح", notFailure: "لا يُحسب ذلك إخفاقًا.", homeTitle: "هل أتيحت فرصة لاستخدام المهارة اليوم؟", schoolTitle: "ملاحظة اليوم",
    homeHint: "أضيفوا كل موقف كما حدث. لا تؤخّروا المساعدة لأجل التسجيل.", invalid: "أدخل أعدادًا صحيحة، والفرص واحدة على الأقل. لا يتجاوز مجموع المستقل والموجّه عدد الفرص.",
    summary: (o: number, i: number, p: number) => `الفرص ${o} · باستقلالية ${i} · بعد تلميح ${p} · لم تُستخدم المهارة ${o - i - p}`, remove: (n: number, a: string) => `حذف الموقف ${n}: ${a}`,
    statuses: { observed: "أتيحت فرص", no_opportunity: "لم تتح فرصة", unobserved: "تعذّرت الملاحظة" } as Record<ObservationStatus, string>,
    prompts: { verbal: "تذكير لفظي", gesture: "إشارة من شخص", model: "عرض مثال", other: "أخرى" } as Record<PromptType, string>,
    counts: { opportunities: "عدد الفرص", independent: "باستقلالية", prompted: "بعد تلميح" }, attempts: { independent: "استخدمها بنفسه", prompted: "استخدمها بعد تذكير", none: "لم يستخدم المهارة" },
  },
  messages: {
    saved: "تم حفظ الملاحظة.", off: "هذه الميزة غير متاحة حاليًا.", failed: "تعذّر الحفظ الآن. احتفظنا بالمدخلات، حاول مرة أخرى.", stale: "تغيّرت الحالة منذ فتح الصفحة. راجع النسخة الحالية.",
    limited: "طلبات كثيرة خلال دقيقة. انتظر قليلًا ثم حاول.", invalid: "تحقّق من المدخلات.", conflict: "حُفظ طلب سابق ببيانات مختلفة. راجع المدخلات قبل حفظ ملاحظة جديدة.", network: "تعذّر الاتصال. احتفظنا بالمدخلات، حاول مرة أخرى.",
  },
  loadError: "تعذّر تحميل البيانات الآن. حدّث الصفحة بعد قليل.",
};
