import type { Step, StepTool, Trigger, WaitReason, HandReason } from "../agent/core";
import type { Answer, Change } from "../agent/rules";
import type { InterventionStatus, ObservationEnvironment, ObservationStatus, PromptType } from "../contracts/agent";
import type { OutcomeReason } from "../skills/outcome";

/** المعدود العربي: واحد، ومثنى، و3–10 جمع، وما فوقها مفرد. */
const count = (n: number, [one, two, few, many]: [string, string, string, string]) =>
  n === 1 ? one : n === 2 ? two : n % 100 >= 3 && n % 100 <= 10 ? `${n} ${few}` : `${n} ${many}`;
const points = (n: number) => count(n, ["نقطة واحدة", "نقطتان", "نقاط", "نقطة"]);

type D = Step["data"];
const env = { school: "المدرسة", home: "البيت" } as Record<ObservationEnvironment, string>;
const pct = (v: D[string]) => (v === null || v === undefined ? "لا قياس" : `${v}%`);
const changes: Record<Change, string> = { reduce_noise: "خفض صوت التلفاز والأجهزة", help_card: "وضع بطاقة تذكير أو وسيلة تواصل قريبة", same_activity: "استخدام النشاط نفسه في المدرسة والبيت" };
const waits: Record<WaitReason, string> = { insufficient: "نحتاج ملاحظات إضافية", goal_reached: "تحقق الهدف في المكانين", small_gap: "الأداء متقارب، لا حاجة إلى تجربة", open_plan: "توجد خطة مفتوحة", question_pending: "بانتظار إجابة الأسرة" };
const hands: Record<HandReason, string> = { concern: "ملاحظة تستدعي انتباه المعلم", no_options: "لا يوجد تغيير آخر مسموح", rejections: "رُفض اقتراحان هذا الأسبوع", model: "الوكيل يطلب رأي المعلم", trial_ended: "انتهت التجربة دون ملاحظات كافية للحكم" };
const verdicts = { sustain: "نستمر ونتابع", review: "تحتاج إلى مراجعة" };

function stepText(tool: StepTool, d: D): { input: string; result: string } {
  switch (tool) {
    case "read_totals": return { input: "مجاميع الأسبوع دون نصوص", result: d.error ? "تعذّرت القراءة" : `عدد الفرص: المدرسة ${d.school_n}، البيت ${d.home_n}` };
    case "load_memory": return { input: "الأسئلة والتجارب السابقة", result: d.error ? "تعذّرت القراءة" : `${d.trials ? `التجارب السابقة: ${d.trials}` : "لا تجارب سابقة"}، ${d.question === "answered" ? "إجابة محفوظة" : d.question === "pending" ? "سؤال مفتوح" : "لا سؤال سابق"}` };
    case "calculate_gap": return { input: `المدرسة ${pct(d.school)} · البيت ${pct(d.home)}`, result: d.points === null ? "لا يمكن حساب الفارق" : `الفارق ${points(Number(d.points))}${d.enough ? "" : "، والبيانات غير كافية"}` };
    case "scan_note": return { input: `الملاحظات النصية: ${d.notes}`, result: d.concern ? "إشارة قلق: تُحال إلى المعلم" : d.withheld ? "نص مشبوه حُجب عن النموذج" : "لا توجد إشارة قلق" };
    case "search_knowledge": return { input: "إرشادات لهذه المهارة", result: d.hits ? `عدد المراجع: ${d.hits}` : "لا توجد مراجع" };
    case "ask_model": return { input: d.attempt ? `المحاولة ${d.attempt}` : "النموذج", result: ({ ok: "وصل اقتراح منظم", timeout: "تجاوز المهلة", quota: "نفدت الحصة", demo_limit: "بلغ العرض حد اليوم، تعمل القواعد الاحتياطية", unavailable: "غير متاح، تعمل القواعد" } as Record<string, string>)[String(d.outcome)] ?? "خطأ في الخدمة" };
    case "check_output": return { input: "قواعد السلامة والتغييرات المسموحة", result: d.passed ? "مقبول" : "مرفوض، لا يطابق القواعد" };
    case "compare_trial": return { input: "قبل التجربة وبعدها لكل مكان", result: `${env[d.target as ObservationEnvironment]} من ${d.target_before}% إلى ${d.target_after}%، والمكان الآخر من ${d.other_before}% إلى ${d.other_after}%` };
    case "decide": return { input: "كل ما سبق", result:
      d.kind === "ask" ? "يسأل الأسرة سؤالًا واحدًا" : d.kind === "propose" ? `يقترح: ${changes[d.detail as Change]}` : d.kind === "wait" ? waits[d.detail as WaitReason]
        : d.kind === "hand" ? `يحيل إلى المعلم: ${hands[d.detail as HandReason]}` : verdicts[d.detail as "sustain" | "review"] };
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
    title: "المهارة المستهدفة", hint: "مهارة واحدة يتابعها الوكيل في المدرسة والبيت.", link: "تعديل المهارة والهدف", assign: "اختر المهارة", none: "لم تُختر مهارة لهذا الطالب بعد.",
    skill: "ما المهارة؟", custom: "مهارة أخرى", customHint: "اكتبها بنفسك.", name: "اسم المهارة", nameHint: "مثال: غسل اليدين", definition: "متى نحسبها ناجحة؟", definitionHint: "سلوك يمكن رؤيته وعدّه، ومتى يحدث", noNames: "لا تكتب اسم الطفل. يظهر النص للأسرة كما كتبته.",
    goal: "الهدف", goalHint: "نسبة المرات التي يستخدم فيها المهارة وحده، في كل مكان.", goalIs: (n: number) => `الهدف ${n}% في المكانين`,
    places: "أين نلاحظها؟", placesHint: "يحتاج الوكيل إلى ملاحظات من المدرسة والبيت ليقارن بينهما.", schoolPlace: "في المدرسة", homePlace: "في البيت", schoolHints: ["ركن اللعب", "الصف", "الساحة"], homeHints: ["غرفة الجلوس", "غرفته", "المطبخ"],
    replaces: "تبدأ المهارة الجديدة بقياس جديد، ويُغلق السؤال أو المسودة المفتوحة. تبقى الملاحظات السابقة محفوظة.", openPlan: "توجد خطة مع الأسرة لهذه المهارة. أكملوها أو أوقفوها أولًا. يمكنك تعديل الهدف والأماكن الآن.", save: "حفظ",
  },
  demo: {
    title: "وكيل تعميم المهارات", tagline: "ينقل ما يتقنه طفلك في المدرسة إلى البيت", cta: "جرّب وكيل تعميم المهارات",
    intro: "طفل يطلب المساعدة بنفسه في المدرسة، ولا يفعل ذلك في البيت. يلاحظ الوكيل الفارق، ويسأل الأسرة، ويقترح تغييرًا واحدًا، ولا يبدأ شيء قبل موافقة الطرفين.",
    teacher: "ادخل كمعلمة", parent: "ادخل كأسرة", entering: "جارٍ الدخول…", note: "كل الأسماء والأرقام هنا خيالية.",
    restart: "ابدأ العرض من جديد", restarting: "نعيد العرض إلى بدايته…", restarted: "عاد العرض إلى بدايته.", midway: "هذا عرض مشترك، اضغط «ابدأ العرض من جديد».",
    wait: (n: number) => `أُعيد العرض إلى بدايته قبل قليل. يمكن إعادته مرة أخرى بعد ${count(n, ["ثانية واحدة", "ثانيتين", "ثوانٍ", "ثانية"])}.`, restartFailed: "تعذّرت إعادة العرض الآن. أعد المحاولة.",
    signInFailed: "تعذّر الدخول إلى العرض. أعد المحاولة.",
  },
  status: {
    draft: "بانتظار موافقة المعلم", teacher_approved: "بانتظار موافقة الأسرة", family_accepted: "وافق الطرفان", active: "التجربة جارية",
    rejected: "مرفوضة", revision_requested: "الأسرة تطلب تعديلًا", completed: "مكتملة",
  } as Record<InterventionStatus, string>,
  run: {
    title: "خطوات الوكيل", live: "يعمل الآن", trigger: "المحفّز", decision: "القرار", empty: "لم يعمل الوكيل لهذه المهارة بعد.", history: "تشغيلات سابقة",
    triggers: { observation: "ملاحظة جديدة", teacher_request: "طلب المعلم", family_answer: "إجابة الأسرة", no_reply: "لم ترد الأسرة", plan_rejected: "رفض الاقتراح", review_due: "حان موعد المراجعة", trial_ended: "انتهت مدة التجربة", scheduled: "فحص مجدول" } as Record<Trigger | "scheduled", string>,
    statuses: { running: "يعمل", question: "بانتظار الأسرة", answered: "أجابت الأسرة", drafted: "بانتظار الموافقة", no_action: "لا إجراء", handed: "أُحيل إلى المعلم", reviewed: "اكتملت المراجعة", closed: "أُغلق", failed: "توقف" },
    sources: { gemini: "Gemini", mock: "نموذج محاكى", fallback: "قواعد احتياطية", rules: "قواعد" },
    tools: { read_totals: "قراءة القياس", load_memory: "استرجاع الذاكرة", calculate_gap: "حساب الفارق", scan_note: "فحص الملاحظات", search_knowledge: "البحث في المعرفة", ask_model: "استشارة النموذج", check_output: "فحص النص المقترح", compare_trial: "مقارنة التجربة", decide: "اتخاذ القرار" } as Record<StepTool, string>,
    total: (ms: number, calls: number) => `${(ms / 1000).toFixed(1)} ثانية · ${calls ? count(calls, ["استدعاء واحد للنموذج", "استدعاءان للنموذج", "استدعاءات للنموذج", "استدعاءً للنموذج"]) : "دون استدعاء للنموذج"}`,
    ms: (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)} ث` : `${n} م.ث`), stepText,
  },
  gap: {
    title: "الأداء المستقل هذا الأسبوع", trialTitle: "الأداء المستقل خلال التجربة", none: "لا يوجد قياس", of: (a: number, b: number) => `${a} من ${b}`,
    need: (where: string, n: number, d: number) => `نحتاج ملاحظات إضافية من ${where} (على الأقل ${n} فرص في ${d} أيام لكل مكان).`, and: " و",
    equal: "الأداء متساوٍ في المكانين", points: (n: number, e: ObservationEnvironment) => `الفارق ${points(n)} لصالح ${env[e]}`,
    forecast: (list: string) => `تقدير الأسبوع القادم إن بقيت الظروف كما هي: ${list}.`, twoWeeks: "خلال أسبوعين",
  },
  outcome: {
    title: "نتيجة التجربة", before: "قبل التجربة", after: "خلال التجربة", period: (a: string, b: string) => `فترة المتابعة من ${a} إلى ${b}`,
    text: (r: OutcomeReason, e: ObservationEnvironment) => {
      const other = e === "home" ? "الصف" : "البيت";
      return ({
        target_rose: `ارتفعت الاستقلالية في ${env[e]} خلال فترة التجربة. نقترح الاستمرار على هذا التغيير ومتابعته. وقد تكون عوامل أخرى أسهمت في ذلك.`,
        other_dropped: `انخفضت الاستقلالية في المكان الآخر. راجعوا ما تغيّر في ${other} قبل أي خطوة جديدة.`,
        other_dropped_target_rose: `ارتفعت الاستقلالية في ${env[e]}، لكنها انخفضت في المكان الآخر. راجعوا ما تغيّر في ${other} قبل أي خطوة جديدة.`,
        no_clear_rise: `لم يظهر ارتفاع واضح في ${env[e]}. راجعوا الخطة معًا واختاروا تغييرًا آخر.`,
      })[r];
    },
  },
  plan: {
    change: "تغيير واحد", step: "ما الذي نفعله؟", hypothesis: "ما نختبره", review: "موعد المراجعة", reviewAfter: (n: number) => `بعد ${n} أيام من بدء التجربة`, references: "مراجع",
    evidence: "القياس", question: "سؤال الأسرة", answer: "الإجابة", noReply: "لم ترد الأسرة", familyNote: "ملاحظة الأسرة",
    stop: "إيقاف التجربة", confirmStop: "تأكيد الإيقاف", approve: "موافقة وإرسال إلى الأسرة", reject: "رفض", edit: "تعديل", start: "ابدأ التجربة", save: "حفظ التعديل", confirmReject: "تأكيد الرفض", reason: "السبب", rejectHint: "يقرأ الوكيل السبب ليقترح بديلًا.",
    editHint: "بعد الحفظ تعود الخطة مسودة، وتلزم موافقة الطرفين من جديد.", requested: (n: string | null) => `طلب الأسرة: ${n ?? "دون تفاصيل"}. عدّل الخطة ثم وافق عليها من جديد.`,
    waitingFamily: "أُرسلت الخطة إلى الأسرة. لا تبدأ التجربة قبل موافقتها.",
  },
  teacher: {
    title: "ماذا فعل الوكيل اليوم", none: "لم يعمل الوكيل اليوم بعد. يبدأ تلقائيًا عند تسجيل ملاحظة.", approvals: "صندوق الموافقات", noApprovals: "لا شيء بانتظار موافقتك.",
    attention: "يحتاج انتباهك", students: "الطلاب والمهارات", open: "افتح", runs: "تشغيلات", questions: "أسئلة إلى الأسر", pending: "بانتظارك", runsList: "تشغيلات اليوم", noStudents: "أضف طلابك أولًا.",
    agent: "وكيل تعميم المهارات", waiting: "وصل السؤال إلى الأسرة. يكمل الوكيل تلقائيًا بعد إجابتها.", analyze: "شغّل الوكيل الآن", reviewed: "راجعت الملاحظة، تابع", working: "الوكيل يعمل…",
    idle: "يعمل الوكيل تلقائيًا بعد كل ملاحظة.", stopped: "توقف الوكيل قبل أن يكمل. لم يُفقد شيء مما سُجّل.", handed: hands, waits,
    demo: "وضع العرض", scan: "شغّل الفحص المجدول", scanHint: "يعمل تلقائيًا مرة كل يوم دون فتح أي صفحة.", scanned: (n: number, ran: number) => `المهارات التي فُحصت: ${n}. عمل الوكيل في ${ran} منها.`,
    due: { family_answer: "إجابة بانتظار المتابعة", no_reply: "لم ترد الأسرة منذ ثلاثة أيام", review_due: "حان موعد المراجعة", trial_ended: "انتهت مدة التجربة" }, dueNote: (d: string) => `${d}. يتابعها الفحص المجدول القادم.`, silence: "ثلاثة أيام دون رد",
    advance: "وضع العرض · تقديم الزمن", improved: "الأسبوع التالي: يتحسن الأداء في البيت", dropped: "الأسبوع التالي: يتراجع الأداء في المدرسة",
    link: "وكيل تعميم المهارات", linkHint: "التشغيلات والموافقات", record: "سجّل ملاحظة اليوم",
  },
  family: {
    title: "مهارة نتابعها معًا", hello: (n: string) => `أهلًا ${n}`, question: "سؤال واحد لكم", note: "تفاصيل تودّون إضافتها", noteHint: "يقرؤها المعلم والوكيل.", thanks: "شكرًا لكم. وصلت إجابتكم إلى المعلم، وستظهر الخطوة التالية هنا.",
    yourAnswer: "إجابتكم", plan: "تجربة صغيرة لهذا الأسبوع", accept: "نوافق على التجربة", revise: "نطلب تعديلًا", reject: "لا نوافق", reviseLabel: "ما الذي تودّون تعديله؟", send: "إرسال الطلب", confirmReject: "تأكيد الرفض",
    statuses: { teacher_approved: "بانتظار موافقتكم", family_accepted: "وافقتم · بانتظار أن يبدأها المعلم", active: "التجربة جارية", revision_requested: "أرسلنا طلب التعديل إلى المعلم" } as Partial<Record<InterventionStatus, string>>,
    none: "لا توجد مهارة للمتابعة الآن.", link: "مهارة نتابعها معًا", linkQuestion: "لديكم سؤال واحد من المعلم", linkPlan: "خطة بانتظار موافقتكم", linkOpen: "سجّلوا ملاحظة وتابعوا التقدم", children: "اختيار الطفل",
  },
  observe: {
    last: (d: string) => `آخر ملاحظة سجّلتها · ${d}`, context: "النشاط", contextHint: "مثال: اللعب بالمكعبات", note: "ملاحظة خاصة بك (اختياري)", save: "حفظ الملاحظة", saving: "جارٍ الحفظ…",
    prompt: "نوع التلميح", notFailure: "لا يُحسب ذلك إخفاقًا.", homeTitle: "هل أتيحت فرصة لاستخدام المهارة اليوم؟", schoolTitle: "ملاحظة اليوم",
    homeHint: "أضيفوا كل موقف كما حدث. لا تؤخّروا المساعدة من أجل التسجيل.", invalid: "أدخل أعدادًا صحيحة، والفرص واحدة على الأقل. يجب ألا يتجاوز مجموع «باستقلالية» و«بعد تلميح» عدد الفرص.",
    summary: (o: number, i: number, p: number) => `الفرص ${o} · باستقلالية ${i} · بعد تلميح ${p} · لم تُستخدم المهارة ${o - i - p}`, remove: (n: number, a: string) => `حذف الموقف ${n}: ${a}`,
    statuses: { observed: "أتيحت فرص", no_opportunity: "لم تتح فرصة", unobserved: "تعذّرت الملاحظة" } as Record<ObservationStatus, string>,
    prompts: { verbal: "تذكير لفظي", gesture: "إشارة من شخص", model: "عرض مثال", other: "أخرى" } as Record<PromptType, string>,
    counts: { opportunities: "عدد الفرص", independent: "باستقلالية", prompted: "بعد تلميح" }, attempts: { independent: "استخدمها بنفسه", prompted: "استخدمها بعد تلميح", none: "لم يستخدمها" },
  },
  messages: {
    saved: "تم حفظ الملاحظة.", off: "هذه الميزة غير متاحة حاليًا.", failed: "تعذّر الحفظ الآن. احتفظنا بالمدخلات، حاول مرة أخرى.", stale: "تغيّرت الحالة منذ فتح الصفحة. راجع النسخة الحالية.",
    limited: "طلبات كثيرة خلال دقيقة. انتظر قليلًا ثم حاول.", invalid: "تحقّق من المدخلات.", conflict: "حُفظ طلب سابق ببيانات مختلفة. راجع المدخلات قبل حفظ ملاحظة جديدة.", network: "تعذّر الاتصال. احتفظنا بالمدخلات، حاول مرة أخرى.",
    scanFailed: "تعذّر الفحص الآن. أعد المحاولة.", agentIdle: "حُفظ ما أدخلته، لكن الوكيل لم يبدأ العمل. أعد المحاولة.", slow: "يستغرق هذا وقتًا أطول من المعتاد. انتظر قليلًا أو أعد المحاولة.", offline: "توقف التحديث المباشر. أعد المحاولة لترى آخر حالة.",
  },
  loadError: "تعذّر تحميل البيانات الآن.", pageError: "حدث خطأ أثناء فتح الصفحة.", retry: "أعد المحاولة",
};
