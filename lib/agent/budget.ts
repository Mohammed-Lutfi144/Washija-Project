import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { geminiModel, type Model } from "./model";

/** خارج Vercel فقط. عدّاد محلي (غير متتبع في Git) لكل استدعاء حقيقي، للتطبيق والتقييم معًا. يُكتب قبل الاستدعاء، فيُحسب حتى الفاشل. */
const FILE = ".agent-budget.json";
export const spent = (): number => existsSync(FILE) ? (JSON.parse(readFileSync(FILE, "utf8")) as { calls: number }).calls : 0;
export const limit = () => Number(process.env.REAL_GEMINI_BUDGET ?? 30);
export function budgetedModel(): Model | null {
  const { GEMINI_API_KEY_DEV: key, GEMINI_MODEL: name } = process.env;
  if (!key || !name) return null;
  const real = geminiModel(key, name);
  return { source: "gemini", hasBackup: real.hasBackup, call: async (request, signal) => {
    const calls = spent();
    if (calls >= limit()) throw Object.assign(new Error("Local budget reached"), { status: 403 });
    writeFileSync(FILE, JSON.stringify({ calls: calls + 1, last: new Date().toISOString() }));
    return real.call(request, signal);
  } };
}
