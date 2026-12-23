import "server-only";
import { AGENT_DEMO } from "./demo-accounts";

/** الوكيل جزء من الموقع ومفعّل دون أي متغير. ENABLE_SKILL_AGENT=false يطفئه. */
export const skillAgentEnabled = () => process.env.ENABLE_SKILL_AGENT !== "false";

/** أدوات العرض (تقديم الزمن، وزر الفحص المجدول) لحسابات مدرسة العرض الخيالية وحدها، في كل البيئات. */
export const demoTools = (profile: { school_id: string | null }) => skillAgentEnabled() && profile.school_id === AGENT_DEMO.school.id;
