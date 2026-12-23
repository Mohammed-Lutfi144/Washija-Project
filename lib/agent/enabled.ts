import "server-only";
import { AGENT_DEMO } from "./demo-accounts";

export function skillAgentEnabled() {
  return process.env.ENABLE_SKILL_AGENT === "true";
}

/** أدوات العرض لا تعمل في الإنتاج مهما كانت المتغيرات. */
export const skillDemoMode = () => process.env.SKILL_DEMO_MODE === "true" && process.env.VERCEL_ENV !== "production";

/**
 * نسخة العرض (Preview) تتصل بالقاعدة نفسها التي يستخدمها الموقع. لذلك لا يعمل الوكيل فيها
 * إلا لحسابات مدرسة العرض، ولا تصل أدوات العرض إلى طالب آخر حتى لو دخل صاحب حساب حقيقي.
 */
export function agentAllowed(profile: { school_id: string | null }) {
  return skillAgentEnabled() && (!skillDemoMode() || profile.school_id === AGENT_DEMO.school.id);
}
