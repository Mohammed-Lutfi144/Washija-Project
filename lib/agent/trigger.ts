import "server-only";
import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Trigger } from "./core";
import { startRun } from "./service";

/** يشغّل الوكيل بعد إرسال الرد، فلا ينتظر المستخدم. فشله لا يُفشل العملية الأصلية. */
export async function triggerAgent(db: SupabaseClient, actor: { id: string; role: string }, skillId: string, trigger: Trigger, eventKey: string) {
  try {
    const { runId, limited, execute } = await startRun(db, createAdminClient(), actor, skillId, trigger, eventKey);
    if (execute) after(execute);
    return { runId, limited: !!limited, started: !!(runId || execute) };
  } catch (error) {
    console.error("[agent] start failed", (error as Error)?.name);
    return { runId: null, limited: false, started: false };
  }
}
