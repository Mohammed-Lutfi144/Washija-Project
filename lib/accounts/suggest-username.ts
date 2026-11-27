import { USERNAME_RE } from "./username";

/** نقحرة بسيطة من العربية إلى أحرف لاتينية لاقتراح اسم مستخدم (يمكن تعديله دائمًا). */
const MAP: Record<string, string> = {
  ا: "a", أ: "a", إ: "i", آ: "a", ٱ: "a", ب: "b", ت: "t", ث: "th", ج: "j", ح: "h", خ: "kh", د: "d", ذ: "th",
  ر: "r", ز: "z", س: "s", ش: "sh", ص: "s", ض: "d", ط: "t", ظ: "z", ع: "a", غ: "gh", ف: "f", ق: "q", ك: "k",
  ل: "l", م: "m", ن: "n", ه: "h", ة: "a", و: "w", ي: "y", ى: "a", ئ: "y", ؤ: "w", ء: "",
};
const SKIP = new Set(["مدرسة", "مدارس", "مركز", "روضة", "معهد", "أكاديمية", "اكاديمية"]);

function translit(word: string): string {
  const w = word.replace(/[ً-ْـ]/g, "").replace(/^ال(?=.{2,})/, "al");
  return [...w].map((ch) => MAP[ch] ?? (/[a-z0-9]/i.test(ch) ? ch.toLowerCase() : "")).join("");
}

/** «مدرسة النور الأهلية» → «alnwr.alahlya.admin»، و«نورة السالم» (دون لاحقة) → «nwra.alsalm» (≤ 24 خانة). */
export function suggestUsername(name: string, suffix = "admin"): string {
  const words = name
    .split(/\s+/)
    .filter((w) => w && !SKIP.has(w))
    .map(translit)
    .filter(Boolean);
  const room = suffix ? 24 - suffix.length - 1 : 24;
  let base = words.join(".").replace(/\.+/g, ".").replace(/^\.|\.$/g, "").slice(0, room).replace(/\.$/, "");
  if (base.length < 3) base = suffix ? "school" : "user";
  const u = suffix ? `${base}.${suffix}` : base;
  if (USERNAME_RE.test(u)) return u;
  return suffix ? `school.${suffix}` : "user.new";
}
