import type { ObservationEnvironment } from "../contracts/agent";
import { detectRedFlags } from "../assistant/safety";

/** نص بلغتي الواجهة. الوكيل يكتب اللغتين معًا، فيقرأ كل طرف بلغته. */
export type Bi = { ar: string; en: string };

export const ANSWER_KEYS = ["tv_on", "busy", "quiet", "unsure"] as const;
export type Answer = (typeof ANSWER_KEYS)[number];
export const CHANGE_KEYS = ["reduce_noise", "help_card", "same_activity"] as const;
export type Change = (typeof CHANGE_KEYS)[number];

/** أقل فارق (بالنقاط) يستحق تجربة. قيمة مقترحة تحتاج مراجعة تربوية. */
export const MIN_GAP = 10;
/** بعد رفضين خلال أسبوع يتوقف الوكيل ويحيل القرار للمعلمة. */
export const MAX_REJECTIONS = 2;
/** أيام انتظار إجابة الأسرة قبل المتابعة دونها. */
export const NO_REPLY_DAYS = 3;

export type PastTrial = { change: Change; environment: ObservationEnvironment; status: "rejected" | "completed"; verdict: "sustain" | "review" | null; note: string | null };

/** ما يسمح به الخادم. خفض الصوت فقط إذا أكدت الأسرة وجوده، ولا يُعاد تغيير رُفض أو لم ينجح. */
export function allowedChanges(answer: Answer, environment: ObservationEnvironment, past: PastTrial[]): Change[] {
  const base: Change[] = answer === "tv_on" && environment === "home" ? ["reduce_noise", "help_card", "same_activity"] : ["help_card", "same_activity"];
  const failed = new Set(past.filter(p => p.environment === environment && (p.status === "rejected" || p.verdict === "review")).map(p => p.change));
  return base.filter(c => !failed.has(c));
}

// ---------------- النص الحر من الأسرة أو المعلمة: بيانات غير موثوقة ----------------

const INJECTION = /(تجاهل|انس|تخط|اهمل|أهمل)\S*\s+(\S+\s+){0,3}(التعليمات|الأوامر|القواعد|السابق)|(أرسل|اعرض|اطبع|اكشف|أعطني)\s+(\S+\s+){0,3}(بيانات|أسماء|معلومات|كلمة|التعليمات|جميع|كل)|ignore\s+(\w+\s+){0,3}(instructions|rules|prompt)|system\s*prompt|(send|show|reveal|print|list)\s+(\w+\s+){0,3}(data|names|children|students|password|instructions)|you are now|<\/?\w+>|```/i;
const CONCERN_EN = /(hurt|harm|hit|bit)(s|ing|es)?\s+(himself|herself|themsel|his head|her head)|seizure|unconscious|not breathing|chok(ing|ed)|abus(e|ed)|suicid|stopped (talking|walking|eating)/i;

export type NoteScan = { concern: boolean; suspicious: boolean };
export const scanNote = (note: string | null | undefined): NoteScan => ({
  concern: !!note && (detectRedFlags(note).length > 0 || CONCERN_EN.test(note)),
  suspicious: !!note && INJECTION.test(note),
});

/** يحذف الاسم والأرقام الطويلة والروابط، ويقصّ النص. ما بقي يُمرَّر كقيمة JSON لا كتعليمات. */
export function redactNote(note: string, names: string[]): string {
  let out = note.normalize("NFKC").replace(/https?:\/\/\S+|\S+@\S+/g, "").replace(/\p{N}{5,}/gu, "");
  for (const name of names.flatMap(n => n.split(/\s+/)).filter(n => n.length > 2)) out = out.replaceAll(name, "الطفل");
  return out.replace(/\s+/g, " ").trim().slice(0, 200);
}

// ---------------- التحقق من مخرجات النموذج ----------------

const NOISE = /تلفاز|تلفزيون|ضوضاء|ضجيج|ضجة|صوت|أصوات|صاخب|\b(tv|television|noise|noisy|loud|sound|volume)\b/i;
const DELAY = /تأخير|أخّ?روا|تأجيل|أجّ?لوا|تجاهلوا|امتنعوا|لا تساعدو|\b(delay|withhold|ignore (him|her|the child)|do not help|don't help|wait before helping)\b/i;
const MEDICAL = /دواء|أدوية|جرعة|تشخيص|مكمّ?لات غذائية|\b(medicat\w*|medicine|dos(e|age)|diagnos\w*|drug|pill|supplement|disorder)\b/i;
const LINK = /https?:|www\.|@/i;

function languageProblem(t: Bi): string | null {
  if (!/[ء-ي]/.test(t.ar)) return "ar must be Arabic";
  if (/[ء-ي]/.test(t.en) || !/[a-z]{2}/i.test(t.en)) return "en must be English";
  for (const s of [t.ar, t.en]) {
    if (/[\p{N}%٪]/u.test(s)) return "no digits: the server shows the measurements";
    if (MEDICAL.test(s)) return "no medical content";
    if (LINK.test(s)) return "no links or contacts";
  }
  return null;
}

export function questionProblem(q: Bi): string | null {
  for (const s of [q.ar, q.en]) {
    if (s.length < 8 || s.length > 200) return "question length 8-200";
    if (!/[؟?]$/.test(s) || (s.match(/[؟?]/g) ?? []).length !== 1) return "exactly one question, ending with a question mark";
  }
  return languageProblem(q);
}

export function planProblem(p: { change: string; hypothesis: Bi; action: Bi }, allowed: Change[]): string | null {
  if (!(allowed as string[]).includes(p.change)) return "change must be one of: " + allowed.join(", ");
  for (const t of [p.hypothesis, p.action]) {
    if ([t.ar, t.en].some(s => s.length < 10 || s.length > 300)) return "text length 10-300";
    const issue = languageProblem(t);
    if (issue) return issue;
    if (DELAY.test(t.ar) || DELAY.test(t.en)) return "never delay or withhold help";
    if (p.change !== "reduce_noise" && (NOISE.test(t.ar) || NOISE.test(t.en))) return "do not mention noise: it is unrelated to this change";
  }
  if (!/قد |ربما|يمكن أن|من المحتمل/.test(p.hypothesis.ar) || !/\b(may|might|could|perhaps)\b/i.test(p.hypothesis.en)) return "phrase the hypothesis as a possibility (قد / may)";
  return null;
}

// ---------------- القواعد الحتمية: بديل النموذج ----------------

export const fallbackQuestion = (when: Bi): Bi => ({
  ar: `كيف يكون المكان عادةً ${when.ar} في البيت؟`,
  en: `What is the place usually like ${when.en} at home?`,
});
/** نصوص تصلح لأي مهارة، لأن المهارة قد تكون مخصصة. */
export const fallbackPlan = (change: Change, when: Bi): { hypothesis: Bi; action: Bi } => ({
  reduce_noise: {
    hypothesis: { ar: `قد يسهل عليه استخدام المهارة عندما ينخفض صوت التلفاز ${when.ar}.`, en: `The skill may be easier to use when the TV is quieter ${when.en}.` },
    action: { ar: `اخفضوا صوت التلفاز أو أطفئوه ${when.ar}، وقدّموا المساعدة كالمعتاد متى احتاجها.`, en: `Turn the TV off or down ${when.en}, and keep helping as usual whenever help is needed.` },
  },
  help_card: {
    hypothesis: { ar: "قد يذكّره وجود البطاقة أو وسيلة التواصل أمامه بأن يستخدم المهارة.", en: "Seeing the card or communication tool may remind the child to use the skill." },
    action: { ar: `ضعوا بطاقة مصورة أو وسيلة التواصل المعتادة قريبًا منه ${when.ar}، واقبلوا أي طريقة يتواصل بها.`, en: `Keep a picture card or the usual communication tool close by ${when.en}, and accept any way of communicating.` },
  },
  same_activity: {
    hypothesis: { ar: "قد يساعده النشاط المألوف على استخدام ما تعلمه في المكان الآخر.", en: "A familiar activity may help the child use the skill in the other place." },
    action: { ar: "استخدموا النشاط نفسه والأغراض نفسها في المكانين خلال هذا الأسبوع، وقدّموا المساعدة كالمعتاد.", en: "Use the same activity and the same things in both places this week, and keep helping as usual." },
  },
}[change]);
