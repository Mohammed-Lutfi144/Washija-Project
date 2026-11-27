import type { Prompt } from "@/lib/ai/gemini";

export type ReportPromptInput = {
  name: string;
  age: number;
  need_type: string;
  communication_mode: string | null;
  interests: string | null;
  learned_today: string;
  behavior_notes: string;
  strengths_today: string | null;
  teacher_notes: string | null;
  activity: { title: string; goal: string | null; instructions: string; duration_minutes: number | null } | null;
};

const dash = (v: string | number | null | undefined) => (v === null || v === undefined || v === "" ? "—" : String(v));

function teacherBlock(i: ReportPromptInput) {
  const a = i.activity;
  return [
    `السياق: الطالب ${i.name}، عمره ${i.age} سنوات، احتياجه ${i.need_type}، طريقة تواصله ${dash(i.communication_mode)}، يحب ${dash(i.interests)}.`,
    "كتابة المعلم اليوم:",
    `- ما تعلّمه: ${i.learned_today}`,
    `- السلوك: ${i.behavior_notes}`,
    `- التميز: ${dash(i.strengths_today)}`,
    `- ملاحظة المعلم: ${dash(i.teacher_notes)}`,
    a
      ? `- النشاط المنزلي: ${a.title} | الهدف: ${dash(a.goal)} | طريقة المعلم: ${a.instructions.replace(/\s*\n\s*/g, " / ")} | المدة: ${a.duration_minutes ? `${a.duration_minutes} دقائق` : "—"}`
      : "- النشاط المنزلي: لا يوجد نشاط اليوم؛ اقترح نشاطًا بسيطًا جدًا يعزز ما تعلّمه اليوم مع الإشارة لذلك في العنوان.",
  ].join("\n");
}

// مثالان كاملان (few-shot): طالب توحد، وطالبة صعوبات تعلم
const EXAMPLE_1_IN = teacherBlock({
  name: "مازن",
  age: 6,
  need_type: "توحد",
  communication_mode: "جزئي مع صور",
  interests: "السيارات والماء",
  learned_today: "طلب الماء ببطاقة الصورة مرتين دون تذكير، وطابق 4 ألوان",
  behavior_notes: "انزعج من صوت المكنسة وغطى أذنيه، ثم هدأ في الركن الهادئ خلال 5 دقائق",
  strengths_today: "رتّب السيارات حسب اللون بدقة",
  teacher_notes: null,
  activity: { title: "مطابقة الألوان بالسيارات", goal: "تعزيز مطابقة الألوان", instructions: "ضعوا 4 أوراق ملونة على الأرض واطلبوا منه وضع كل سيارة على لونها وامدحوه", duration_minutes: 10 },
});
const EXAMPLE_1_OUT = {
  greeting: "يوم جميل لمازن! طلب الماء ببطاقة الصورة مرتين دون أي تذكير.",
  learned: "تدرّب مازن على طلب ما يريد بالبطاقات، وطابق 4 ألوان بنجاح.",
  behavior: "انزعج قليلًا من صوت المكنسة، وهدأ في الركن الهادئ خلال 5 دقائق.",
  highlight: "رتّب سياراته حسب اللون بدقة لافتة.",
  teacher_message: null,
  activity: {
    title: "مطابقة الألوان بالسيارات",
    why: "يقوّي قدرته على مطابقة الألوان باستخدام شيء يحبه.",
    steps: ["ضعوا 4 أوراق ملونة على الأرض.", "أعطوا مازن سيارة واحدة في كل مرة.", "اطلبوا منه وضع السيارة على الورقة التي بلونها.", "امدحوه فور كل مطابقة صحيحة."],
    materials: ["4 أوراق ملونة", "سيارات ألعاب بنفس الألوان"],
    duration_minutes: 10,
    tip: "اختاروا مكانًا هادئًا بلا أصوات عالية ليركّز.",
  },
  encouragement: "متابعتكم اليومية تصنع فرقًا حقيقيًا في تقدّم مازن.",
};

const EXAMPLE_2_IN = teacherBlock({
  name: "هند",
  age: 9,
  need_type: "صعوبات تعلم",
  communication_mode: "لفظي",
  interests: "الرسم",
  learned_today: "قرأت 4 كلمات من 3 حروف بالحروف الملونة، وخلطت بين ب و ت",
  behavior_notes: "توترت عند القراءة أمام زميلاتها وطلبت التوقف، وقرأت للمعلمة وحدها بارتياح",
  strengths_today: null,
  teacher_notes: "نرجو تجنب القراءة الجهرية أمام الآخرين حاليًا",
  activity: { title: "صيد الحروف", goal: "التمييز بين ب و ت", instructions: "اكتبوا ب و ت على بطاقات بلونين مختلفين\nاخلطوها\nاطلبوا منها التقاط حرف معين\nثم ترسم شيئًا يبدأ به", duration_minutes: 10 },
});
const EXAMPLE_2_OUT = {
  greeting: "أحسنت هند اليوم! قرأت 4 كلمات كاملة بالحروف الملونة.",
  learned: "تدرّبت على قراءة كلمات قصيرة، وما زالت تتمرن على التفريق بين حرفي ب و ت.",
  behavior: "شعرت ببعض التوتر عند القراءة أمام زميلاتها، وقرأت للمعلمة وحدها بارتياح.",
  highlight: null,
  teacher_message: "نرجو تجنب القراءة الجهرية أمام الآخرين حاليًا.",
  activity: {
    title: "صيد الحروف",
    why: "يساعدها على التفريق بين حرفي ب و ت بطريقة ممتعة.",
    steps: ["اكتبوا حرفي ب و ت على بطاقات بلونين مختلفين.", "اخلطوا البطاقات على الطاولة.", "اطلبوا منها التقاط حرف معين.", "دعوها ترسم شيئًا يبدأ بهذا الحرف."],
    materials: ["بطاقات ورقية", "أقلام تلوين"],
    duration_minutes: 10,
    tip: "مارسوا النشاط معها وحدها في جو هادئ دون استعجال.",
  },
  encouragement: "صبركم وتشجيعكم يبنيان ثقة هند بنفسها خطوة بخطوة.",
};

const SYSTEM = `الدور: أنت مختص في التربية الخاصة تكتب لأولياء الأمور بلغة عربية فصحى بسيطة ودافئة.
المهمة: اكتب تقريرًا يوميًا قصيرًا للأهل من كتابة المعلم، وبسّط النشاط المنزلي إلى خطوات واضحة ينفذها أي ولي أمر.
القيود:
- اعتمد على كتابة المعلم وحدها، ولا تخترع أحداثًا أو أرقامًا أو تفاصيل لم تُذكر.
- لا تشخيص ولا نصائح طبية أو دوائية.
- ابدأ بنقطة إيجابية حقيقية من كتابة المعلم.
- صِف السلوك الصعب بلغة لطيفة غير مُقلقة، دون إخفائه.
- الخطوات من 3 إلى 5، كل خطوة جملة واحدة تبدأ بفعل.
- highlight و teacher_message تكون null إن لم يكتب المعلم شيئًا فيهما.
- materials قائمة فارغة إن لم يلزم أدوات.
- مجموع نصوص التقرير 150 كلمة فأقل.
- خاطب الأهل بصيغة الجمع (افعلوا، امدحوه).
صيغة المخرج: JSON فقط حسب المخطط.

مثال 1 (المدخل):
${EXAMPLE_1_IN}
مثال 1 (المخرج):
${JSON.stringify(EXAMPLE_1_OUT)}

مثال 2 (المدخل):
${EXAMPLE_2_IN}
مثال 2 (المخرج):
${JSON.stringify(EXAMPLE_2_OUT)}`;

/** أمر التقرير اليومي (القسم 7.1). */
export function buildReportPrompt(input: ReportPromptInput): Prompt {
  return { system: SYSTEM, user: `${teacherBlock(input)}\n\nاكتب التقرير الآن بصيغة JSON.` };
}
