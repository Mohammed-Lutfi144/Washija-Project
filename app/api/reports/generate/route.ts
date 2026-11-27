import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getProfile } from "@/lib/auth";
import { generateReportForLog } from "@/lib/reports/generate";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.object({ log_id: z.uuid() });

/** POST /api/reports/generate — يولّد (أو يعيد توليد) تقرير سجل يومي. للمعلم صاحب الطالب فقط. */
export async function POST(request: NextRequest) {
  const profile = await getProfile();
  if (!profile) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (profile.role !== "teacher") return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_body" }, { status: 400 });

  const supabase = await createClient();
  try {
    const result = await generateReportForLog(supabase, parsed.data.log_id);
    if (!result) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "save_failed" }, { status: 500 });
  }
}
