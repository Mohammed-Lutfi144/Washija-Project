import { Suspense } from "react";
import { connection } from "next/server";
import { RestartDemo } from "@/components/skills/restart-demo";
import { demoStarted } from "@/lib/agent/demo-reset";
import type { Lang } from "@/lib/i18n";
import { createAdminClient } from "@/lib/supabase/admin";

async function Bar({ lang, to }: { lang: Lang; to?: string }) {
  await connection();
  return <RestartDemo lang={lang} to={to} started={await demoStarted(createAdminClient()).catch(() => false)} />;
}
/** زر البداية من جديد. لصفحة العرض وحسابات مدرسة العرض وحدها. */
export const DemoBar = (props: { lang: Lang; to?: string }) => <Suspense><Bar {...props} /></Suspense>;
