import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AIError } from "../ai/gemini";
import { todayISO } from "../dates";
import { createAdminClient } from "../supabase/admin";
import { AGENT_DEMO } from "./demo-accounts";
import { fixedId } from "./demo-reset";
import type { Model } from "./model";

/** استدعاءات النموذج لمدرسة العرض في اليوم (بتوقيت الرياض)، شاملة الإعادة وكل صفحات المدرسة. لا يمس المدارس الأخرى. */
const DEFAULT_LIMIT = 60;
export const demoLimit = () => {
  const raw = process.env.DEMO_GEMINI_DAILY_LIMIT?.trim(), n = Number(raw);
  return raw && Number.isInteger(n) && n >= 0 ? n : DEFAULT_LIMIT;
};
export class DemoLimitError extends Error { name = "DemoLimitError"; }

/** يحجز استدعاءً قبل إرساله. لكل استدعاء رقم بمعرّف ثابت، فلا يتجاوز طلبان متزامنان الحد. تعذّر العدّ يعني المنع. */
export async function takeDemoCall(db: SupabaseClient, limit = demoLimit(), day = todayISO()): Promise<boolean> {
  const used = await db.from("audit_log").select("id", { count: "exact", head: true })
    .eq("school_id", AGENT_DEMO.school.id).eq("action", "demo.gemini").gte("created_at", `${day}T00:00:00+03:00`);
  if (used.error) return false;
  for (let n = used.count ?? 0; n < limit; n++) {
    const { error } = await db.from("audit_log").insert({ id: fixedId(`gemini:${day}:${n}`), school_id: AGENT_DEMO.school.id, action: "demo.gemini" });
    if (!error) return true;
    if (error.code !== "23505") return false;
  }
  return false;
}

/** نموذج الوكيل لطلاب مدرسة العرض: عند بلوغ الحد يرمي DemoLimitError، فتكمل القواعد. */
export const limitedModel = (model: Model, db: SupabaseClient): Model => ({
  ...model,
  call: async (request, signal) => {
    if (!(await takeDemoCall(db))) throw new DemoLimitError("Demo limit reached");
    return model.call(request, signal);
  },
});

/** للتقارير والأنماط والمساعد: فحص قبل كل استدعاء لمدرسة العرض، ولا شيء لغيرها. */
export const demoGuard = (schoolId: string | null | undefined) => schoolId !== AGENT_DEMO.school.id ? undefined : async () => {
  if (!(await takeDemoCall(createAdminClient()))) throw new AIError("Demo limit reached", "config");
};
