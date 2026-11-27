/**
 * صياغة العدد مع المعدود بالعربية: واحد، اثنان، 3–10 (جمع)، 11+ (مفرد منصوب).
 * مثال: countNoun(1, STUDENTS) → «طالب واحد»، countNoun(5, STUDENTS) → «5 طلاب»، countNoun(12, STUDENTS) → «12 طالبًا».
 */
export type NounForms = { one: string; two: string; few: string; many: string };

export function countNoun(n: number, f: NounForms): string {
  if (n === 0) return `لا ${f.few}`;
  if (n === 1) return f.one;
  if (n === 2) return f.two;
  if (n % 100 >= 3 && n % 100 <= 10) return `${n} ${f.few}`;
  return `${n} ${f.many}`;
}

export const STUDENTS: NounForms = { one: "طالب واحد", two: "طالبان", few: "طلاب", many: "طالبًا" };
export const TEACHERS: NounForms = { one: "معلم واحد", two: "معلمان", few: "معلمين", many: "معلمًا" };
