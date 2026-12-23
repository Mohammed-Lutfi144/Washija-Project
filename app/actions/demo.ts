"use server";

import { restartDemoSchool, type DemoRestart } from "@/lib/agent/demo-reset";
import { skillAgentEnabled } from "@/lib/agent/enabled";
import { createAdminClient } from "@/lib/supabase/admin";

/** متاح دون دخول لأنه زر في صفحة العرض العامة. لا يقبل أي مدخل، ولا يمس إلا مدرسة العرض، ومرة كل دقيقة. */
export async function restartDemo(): Promise<DemoRestart> {
  if (!skillAgentEnabled()) return { ok: false, code: "failed" };
  return restartDemoSchool(createAdminClient(), "visitor");
}
