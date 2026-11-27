/**
 * فحص تباين أزواج (نص/خلفية) المستخدمة في الواجهة مقابل WCAG AA (4.5:1 للنص العادي).
 * يقرأ القيم من app/globals.css مباشرة.  التشغيل: npm run check:contrast
 */
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const tok = {};
for (const [, name, val] of css.matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6})\s*;/gi)) tok[name] ??= val; // أول تعريف (:root)
tok["muted-on-tint"] = css.match(/\.surface-tint\s*{[^}]*--muted:\s*(#[0-9a-f]{6})/i)[1];
tok.white = "#ffffff";

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (h) => {
  const [r, g, b] = rgb(h).map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

// [نص، خلفية، أين يُستخدم]
const pairs = [
  ["text", "bg", "النص الأساسي"],
  ["text", "surface", "النص على البطاقات"],
  ["text", "brand-pink", "الهيدر الوردي"],
  ["text", "brand-pink-soft", "النص على الأسطح الوردية"],
  ["muted", "bg", "النص الثانوي"],
  ["muted", "surface", "النص الثانوي على البطاقات"],
  ...["brand-pink-soft", "accent-soft", "sky-soft", "lavender-soft", "success-soft", "warning-soft", "gentle-red-soft"].map((b) => ["muted-on-tint", b, "النص الثانوي داخل .surface-tint"]),
  ["primary-ink", "brand-pink", "عنوان كبير على الهيدر الوردي", 3],
  ["white", "primary", "الأزرار الأساسية"],
  ["white", "primary-hover", "الأزرار عند المرور"],
  ["primary", "surface", "الروابط"],
  ["primary", "bg", "الروابط على الخلفية"],
  ["primary-ink", "brand-pink-soft", "شارات/شرائح مختارة"],
  ...["accent", "sky", "lavender", "success", "warning", "gentle-red"].flatMap((c) => [
    [`${c}-ink`, `${c}-soft`, `شارة ${c}`],
    [`${c}-ink`, "surface", `نص ${c} على البطاقات`],
    [`${c}-ink`, "bg", `نص ${c} على الخلفية`],
  ]),
];

let fails = 0;
for (const [fg, bgName, where, min = 4.5] of pairs) {
  const r = ratio(tok[fg], tok[bgName]);
  const ok = r >= min;
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${r.toFixed(2).padStart(5)}:1${min !== 4.5 ? ` (≥${min} نص كبير)` : ""}  ${fg} (${tok[fg]}) on ${bgName} (${tok[bgName]})  — ${where}`);
}
console.log(fails ? `\n${fails} pair(s) below threshold` : `\nAll ${pairs.length} pairs pass (4.5:1 normal text, 3:1 large text)`);
process.exit(fails ? 1 : 0);
