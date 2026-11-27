import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getProfile } from "@/lib/auth";
import { analyzeNowForTeacher } from "@/lib/patterns/run";

const bodySchema = z.object({ student_id: z.uuid() });

/** POST /api/patterns/analyze — يشغّل المستويات الثلاثة والقواعد الثابتة فورًا لطالب من طلاب المعلم. */
export async function POST(request: NextRequest) {
  const profile = await getProfile();
  if (!profile) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (profile.role !== "teacher") return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_body" }, { status: 400 });

  const res = await analyzeNowForTeacher(parsed.data.student_id);
  if (!res.ok) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json(res);
}
