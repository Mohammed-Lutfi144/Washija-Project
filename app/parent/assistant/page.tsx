import type { Metadata } from "next";
import { MessageCircleHeart } from "lucide-react";
import { AssistantChat, type ChatMessage } from "@/components/assistant-chat";
import { requireRole } from "@/lib/auth";
import { getChild } from "@/lib/parent";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "المساعد — وَشيجة" };

export default async function AssistantPage({ searchParams }: PageProps<"/parent/assistant">) {
  const profile = await requireRole("parent");
  const child = await getChild();
  const sp = await searchParams;
  const supabase = await createClient();

  const { data } = await supabase
    .from("chat_messages")
    .select("id, role, content, sources")
    .eq("student_id", child.id)
    .eq("parent_id", profile.id)
    .order("created_at", { ascending: false })
    .limit(30);
  const messages = ((data ?? []) as ChatMessage[]).reverse();
  const q = typeof sp.q === "string" ? sp.q.slice(0, 1000) : "";

  return (
    <div>
      <div className="mb-5 flex items-center gap-3">
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-lavender-soft text-lavender-ink">
          <MessageCircleHeart className="h-6 w-6" aria-hidden />
        </span>
        <div>
          <h1 className="text-2xl font-bold">مساعد وَشيجة</h1>
          <p className="text-sm text-muted">مرشد تربوي يعرف يوم {child.full_name} ويجيب بلطف.</p>
        </div>
      </div>
      <AssistantChat childName={child.full_name} initialMessages={messages} initialQuestion={q} />
    </div>
  );
}
