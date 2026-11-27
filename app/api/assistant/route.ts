import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { AIError, streamText, type ChatTurn } from "@/lib/ai/gemini";
import { buildAssistantSystem } from "@/lib/ai/prompts/assistant";
import { buildAssistantContext, extractSources } from "@/lib/assistant/context";
import { ASSISTANT_FALLBACK, URGENT_NOTICE, detectRedFlags } from "@/lib/assistant/safety";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.object({
  message: z.string().trim().min(1).max(1000),
  student_id: z.uuid().optional(),
});

/** فاصل بين نص الرد المبثوث وبيانات المصادر في نهاية البث. */
const SOURCES_MARK = "\u0000";

/**
 * POST /api/assistant — مساعد ولي الأمر (القسم 6.5).
 * الطفل يُحدَّد من الخادم عبر RLS (لا يُوثق بمعرّف من العميل)، والرد يُبث نصًا،
 * ثم «\0» + JSON المصادر. تُحفظ الرسالتان في chat_messages.
 */
export async function POST(request: NextRequest) {
  const profile = await getProfile();
  if (!profile) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (profile.role !== "parent") return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  const { message, student_id } = parsed.data;

  const supabase = await createClient();
  // RLS: لا يعود إلا أطفال ولي الأمر؛ معرّف طفل آخر ← 403
  let q = supabase.from("students").select("id").order("full_name").limit(1);
  if (student_id) q = q.eq("id", student_id);
  const { data: kids } = await q;
  const childId = kids?.[0]?.id;
  if (!childId) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const { data: history } = await supabase
    .from("chat_messages")
    .select("role, content")
    .eq("student_id", childId)
    .eq("parent_id", profile.id)
    .order("created_at", { ascending: false })
    .limit(10);

  const { error: saveErr } = await supabase
    .from("chat_messages")
    .insert({ student_id: childId, parent_id: profile.id, role: "user", content: message });
  if (saveErr) return NextResponse.json({ error: "save_failed" }, { status: 500 });

  const { ctx, logRefs, knowledge } = await buildAssistantContext(supabase, childId, message);
  // Gemini يتوقع محادثة تبدأ بالمستخدم وتتناوب الأدوار: نحذف البداية بـ model وندمج المتتالي
  const turns: ChatTurn[] = [];
  for (const t of [
    ...(history ?? []).reverse().map((m) => ({ role: m.role === "assistant" ? ("model" as const) : ("user" as const), text: m.content })),
    { role: "user" as const, text: message },
  ]) {
    if (!turns.length && t.role === "model") continue;
    const last = turns.at(-1);
    if (last?.role === t.role) last.text += `\n\n${t.text}`;
    else turns.push({ ...t });
  }
  const flags = detectRedFlags(message);
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let reply = "";
      const emit = (t: string) => {
        reply += t;
        controller.enqueue(encoder.encode(t));
      };
      if (flags.length) emit(`${URGENT_NOTICE}\n\n`);

      let fallback = false;
      try {
        for await (const part of streamText("assistant", buildAssistantSystem(ctx), turns)) emit(part);
      } catch (err) {
        if (!(err instanceof AIError)) console.error("[assistant] unexpected error");
        fallback = true;
        emit(ASSISTANT_FALLBACK);
      }

      const sources = { ...extractSources(reply, logRefs, knowledge), red_flags: flags, fallback, logs_count: logRefs.length };
      await supabase
        .from("chat_messages")
        .insert({ student_id: childId, parent_id: profile.id, role: "assistant", content: reply, sources });
      controller.enqueue(encoder.encode(SOURCES_MARK + JSON.stringify(sources)));
      controller.close();
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}
