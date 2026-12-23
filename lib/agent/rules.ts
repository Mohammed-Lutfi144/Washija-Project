import type { ObservationEnvironment } from "../contracts/agent";

export const ANSWERS = {
  tv_on: "يوجد صوت تلفاز أو أجهزة",
  busy: "يوجد أشخاص كثيرون أو حديث",
  quiet: "المكان هادئ",
  unsure: "لست متأكدًا",
} as const;
export type Answer = keyof typeof ANSWERS;

export const CHANGES = {
  reduce_noise: "خفض صوت التلفاز والأجهزة أثناء اللعب",
  help_card: "وضع وسيلة طلب المساعدة قريبًا أثناء اللعب",
  same_activity: "استخدام اللعبة نفسها في المدرسة والبيت",
} as const;
export type Change = keyof typeof CHANGES;

export const ENV_LABEL: Record<ObservationEnvironment, string> = { school: "المدرسة", home: "البيت" };
/** أقل فارق (بالنقاط) يستحق تجربة. قيمة عرض مقترحة تحتاج مراجعة تربوية. */
export const MIN_GAP = 10;

export type PreviousTrial = { change: Change; environment: ObservationEnvironment; status: "rejected" | "completed"; verdict: string | null };

/** ما يسمح به الخادم. خفض الصوت فقط إذا أكدت الأسرة وجوده، ولا يُعاد تغيير رُفض أو لم ينجح. */
export function allowedChanges(answer: Answer, environment: ObservationEnvironment, previous: PreviousTrial | null): Change[] {
  const all: Change[] = answer === "tv_on" && environment === "home"
    ? ["reduce_noise", "help_card", "same_activity"] : ["help_card", "same_activity"];
  const failed = previous?.environment === environment && (previous.status === "rejected" || previous.verdict === "review");
  return failed ? all.filter(c => c !== previous.change) : all;
}

const NOISE = /تلفاز|تلفزيون|ضوضاء|ضجيج|ضجة|صوت|أصوات|صاخب/;
const DELAY = /(تأخير|أخّ?روا|تأجيل|أجّ?لوا|تجاهلوا|امتنعوا|لا تساعدو)/;

export function questionProblem(text: string): string | null {
  if (text.length < 8 || text.length > 200) return "طول السؤال من 8 إلى 200 حرف";
  if (!/[ء-ي]/.test(text) || !/[؟?]$/.test(text)) return "اكتب سؤالًا عربيًا ينتهي بعلامة استفهام";
  if ((text.match(/[؟?]/g) ?? []).length > 1) return "اكتب سؤالًا واحدًا فقط";
  if (/[\p{N}%٪]/u.test(text)) return "لا تكتب أرقامًا في السؤال";
  return null;
}

export function planProblem(p: { change: Change; hypothesis: string; action: string }, allowed: Change[]): string | null {
  if (!allowed.includes(p.change)) return "التغيير غير مسموح وفق إجابة الأسرة. المسموح: " + allowed.join(", ");
  for (const text of [p.hypothesis, p.action]) {
    if (text.length < 10 || text.length > 400 || !/[ء-ي]/.test(text)) return "اكتب نصًا عربيًا من 10 إلى 400 حرف";
    if (/[\p{N}%٪]/u.test(text)) return "لا تكتب أرقامًا، فالخادم يعرض القياس";
    if (p.change !== "reduce_noise" && NOISE.test(text)) return "لا تذكر الصوت، فالتغيير المختار لا يتعلق به";
    if (DELAY.test(text)) return "لا تقترح تأخير المساعدة أو منعها";
  }
  if (!/(قد|ربما|يمكن أن|من المحتمل)/.test(p.hypothesis)) return "صغ الفرضية كاحتمال باستخدام «قد» أو «ربما»";
  return null;
}
