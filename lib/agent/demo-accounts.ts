import { usernameToEmail } from "../accounts/username";

/**
 * مدرسة عرض الوكيل وحساباتها. منفصلة عن «مدرسة العرض» القائمة (demo.teacher و@demo.washeeja)،
 * لأن scripts/seed.ts يحذف تلك الحسابات، ولأن الأسماء نفسها مستخدمة في الموقع.
 * المعرّف الثابت يحدد ما يملكه سكربت العرض، لا الاسم.
 */
export const AGENT_DEMO = {
  school: { id: "a9e27000-0000-4000-8000-000000000001", name: "مدرسة عرض الوكيل — بيانات خيالية", city: "الرياض" },
  teacher: usernameToEmail("agent.teacher"),
  otherTeacher: usernameToEmail("agent.teacher2"),
  parent: "family1@agent-demo.example",
  otherParent: "family2@agent-demo.example",
} as const;
export const AGENT_DEMO_EMAILS: readonly string[] = [AGENT_DEMO.teacher, AGENT_DEMO.otherTeacher, AGENT_DEMO.parent, AGENT_DEMO.otherParent];
