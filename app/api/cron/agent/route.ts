import { NextResponse, type NextRequest } from "next/server";
import { restartDemoSchool } from "@/lib/agent/demo-reset";
import { skillAgentEnabled } from "@/lib/agent/enabled";
import { runScheduledScan } from "@/lib/agent/scheduled";
import { createAdminClient } from "@/lib/supabase/admin";

/** الحد الأقصى في Vercel Hobby. الفحص يتوقف قبله ويترك الباقي لليوم التالي. */
export const maxDuration = 300;

/**
 * GET /api/cron/agent — فحص الوكيل اليومي (Vercel Cron، مرة في اليوم كما يسمح Hobby)، محمي بـ CRON_SECRET.
 * يعيد مدرسة العرض إلى البداية أولًا، فلا يستهلك الفحص حصة على رحلة تركها زائر. فشل الإعادة لا يوقف الفحص.
 * منفصل عن مهمة الأنماط كي لا يستهلك أحدهما مهلة الآخر أو يوقفه خطؤه. الرد أعداد ومعرّفات فقط.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  // معطّلة: لا استعلام، فلا تتأثر قاعدة بلا جداول الوكيل
  if (!skillAgentEnabled()) return NextResponse.json({ skipped: "disabled" });
  try {
    const admin = createAdminClient();
    const reset = await restartDemoSchool(admin, "daily");
    return NextResponse.json({ demo: reset.ok ? "reset" : reset.code, ...(await runScheduledScan(admin)) });
  } catch (error) {
    console.error("[agent] scheduled scan failed", (error as Error)?.message.startsWith("db ") ? (error as Error).message : (error as Error)?.name);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
