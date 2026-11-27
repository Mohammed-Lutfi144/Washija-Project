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

/** «مدرسة النور الأهلية» → «alnwr.alahlya.admin» (≤ 24 خانة، يطابق USERNAME_RE). */
export function suggestUsername(name: string, suffix = "admin"): string {
  const words = name
    .split(/\s+/)
    .filter((w) => w && !SKIP.has(w))
    .map(translit)
    .filter(Boolean);
  const room = 24 - suffix.length - 1;
  let base = words.join(".").replace(/\.+/g, ".").replace(/^\.|\.$/g, "").slice(0, room).replace(/\.$/, "");
  if (base.length < 3) base = "school";
  const u = `${base}.${suffix}`;
  return USERNAME_RE.test(u) ? u : `school.${suffix}`;
}
