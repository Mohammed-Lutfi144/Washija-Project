"use client";

import { useEffect, useRef, useState } from "react";
import { BookMarked, Info, LoaderCircle, MessageCircleHeart, Send, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatArabicDate } from "@/lib/dates";
import { URGENT_NOTICE } from "@/lib/assistant/safety";
import { cn } from "@/lib/utils";

export type ChatSources = {
  logs?: { id: string; date: string }[];
  knowledge?: { title: string; source_name: string | null; source_url: string | null }[];
  red_flags?: string[];
  fallback?: boolean;
};
export type ChatMessage = { id: string; role: "user" | "assistant"; content: string; sources: ChatSources | null };

const SOURCES_MARK = "\u0000";

function Sources({ s }: { s: ChatSources }) {
  const logs = s.logs ?? [];
  const k = s.knowledge ?? [];
  if (!logs.length && !k.length) return null;
  return (
    <details className="mt-3 border-t border-lavender/30 pt-2 text-sm">
      <summary className="flex cursor-pointer list-none items-center gap-1 text-lavender-ink [&::-webkit-details-marker]:hidden">
        <BookMarked className="h-4 w-4" aria-hidden />
        استند إلى: {[...logs.slice(0, 3).map((l) => `سجل ${formatArabicDate(l.date, { day: "numeric", month: "long" })}`), ...k.slice(0, 2).map((x) => `مصدر: ${(x.source_name ?? "").split(" — ")[0]}`)].join(" · ")}
        {logs.length + k.length > 5 ? " …" : ""}
      </summary>
      <ul className="mt-2 space-y-1 text-muted">
        {logs.map((l) => (
          <li key={l.id}>سجل المتابعة: {formatArabicDate(l.date)}</li>
        ))}
        {k.map((x) => (
          <li key={x.title}>
            {x.title} —{" "}
            {x.source_url ? (
              <a href={x.source_url} target="_blank" rel="noopener noreferrer" className="text-lavender-ink underline">
                {x.source_name}
              </a>
            ) : (
              x.source_name
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}

/** عرض خفيف لنص الرد: **غامق** يصبح <strong>، وتُزال علامات العناوين إن ظهرت. */
function RichText({ text }: { text: string }) {
  const clean = text.replace(/^#{1,6}\s+/gm, "");
  return (
    <>
      {clean.split(/(\*\*[^*\n]+\*\*)/g).map((part, i) =>
        part.startsWith("**") && part.endsWith("**") && part.length > 4 ? <strong key={i}>{part.slice(2, -2)}</strong> : part,
      )}
    </>
  );
}

function Bubble({ m, streaming }: { m: ChatMessage; streaming?: boolean }) {
  const mine = m.role === "user";
  return (
    <li className={cn("flex", mine ? "justify-start" : "justify-end")}>
      <div
        className={cn(
          "max-w-[88%] rounded-2xl px-4 py-3 leading-relaxed whitespace-pre-wrap",
          mine ? "surface-tint rounded-ss-md bg-lavender-soft" : "rounded-se-md border border-lavender/40 bg-surface",
        )}
      >
        {!mine && (
          <p className="mb-1 flex items-center gap-1 text-xs font-medium text-lavender-ink">
            <MessageCircleHeart className="h-3.5 w-3.5" aria-hidden />
            مساعد وَشيجة
            {m.sources?.fallback && <TriangleAlert className="h-3.5 w-3.5 text-warning" aria-label="رد احتياطي" />}
          </p>
        )}
        {mine ? (
          m.content
        ) : m.content.startsWith(URGENT_NOTICE) ? (
          <>
            {/* إشعار الخطر يضيفه الخادم أولًا؛ يُعرض في صندوق مستقل */}
            <p role="alert" className="mb-3 flex items-start gap-2 rounded-xl bg-gentle-red-soft p-3 font-medium text-gentle-red-ink">
              <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
              {URGENT_NOTICE}
            </p>
            <RichText text={m.content.slice(URGENT_NOTICE.length).trimStart()} />
          </>
        ) : (
          <RichText text={m.content} />
        )}
        {streaming && <span className="ms-1 inline-block h-4 w-1.5 animate-pulse rounded bg-lavender align-middle" aria-hidden />}
        {!mine && m.sources && <Sources s={m.sources} />}
      </div>
    </li>
  );
}

/** محادثة المساعد (القسم 6.5): بطاقات هادئة بلون lavender، أسئلة مقترحة، بث تدريجي للرد. */
export function AssistantChat({
  childName,
  initialMessages,
  initialQuestion,
}: {
  childName: string;
  initialMessages: ChatMessage[];
  initialQuestion: string;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [input, setInput] = useState(initialQuestion);
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const suggestions = [
    "كيف أطبق نشاط اليوم؟",
    `لماذا يرفض ${childName} النشاط أحيانًا؟`,
    `ما الذي تحسّن عند ${childName} مؤخرًا؟`,
    "كيف أتعامل مع نوبات الغضب في البيت؟",
  ];

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, waiting]);

  async function send(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    setError(null);
    setBusy(true);
    setWaiting(true);
    setInput("");
    const replyId = `a-${Date.now()}`;
    setMessages((m) => [...m, { id: `u-${Date.now()}`, role: "user", content: q, sources: null }]);

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: q }),
      });
      if (!res.ok || !res.body) throw new Error(String(res.status));
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let raw = "";
      setMessages((m) => [...m, { id: replyId, role: "assistant", content: "", sources: null }]);
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        raw += decoder.decode(value, { stream: true });
        const [text, meta] = raw.split(SOURCES_MARK);
        if (text) setWaiting(false);
        let sources: ChatSources | null = null;
        if (meta) {
          try {
            sources = JSON.parse(meta);
          } catch {
            // ما زالت بيانات المصادر تصل
          }
        }
        setMessages((m) => m.map((x) => (x.id === replyId ? { ...x, content: text, sources } : x)));
      }
    } catch {
      setMessages((m) => m.filter((x) => x.id !== replyId));
      setError("تعذّر إرسال السؤال الآن. تحققوا من الاتصال وحاولوا مرة أخرى.");
      setInput(q);
    } finally {
      setBusy(false);
      setWaiting(false);
      inputRef.current?.focus();
    }
  }

  const streamingId = busy ? messages.at(-1)?.id : undefined;

  return (
    <div className="flex flex-col gap-4">
      {messages.length === 0 && (
        <div className="surface-tint rounded-2xl border border-lavender/40 bg-lavender-soft p-5">
          <p className="font-medium">اسألوا عن أي شيء يخص يوم {childName} وأنشطته.</p>
          <p className="mt-1 text-sm text-muted">يجيب المساعد بالاعتماد على سجل {childName} ومصادر موثوقة.</p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => send(s)}
                className="min-h-11 cursor-pointer rounded-xl border border-lavender/50 bg-surface px-4 py-2 text-start text-sm transition-colors hover:bg-lavender/20"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      <ul className="flex flex-col gap-3" aria-live="polite">
        {messages.map((m) => (
          <Bubble key={m.id} m={m} streaming={m.id === streamingId && !waiting} />
        ))}
        {waiting && (
          <li className="flex justify-end">
            <span className="inline-flex items-center gap-2 rounded-2xl border border-lavender/40 bg-surface px-4 py-3 text-sm text-lavender-ink" role="status">
              <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />
              المساعد يكتب…
            </span>
          </li>
        )}
      </ul>
      <div ref={endRef} />

      {error && (
        <p role="alert" className="rounded-xl bg-gentle-red-soft px-4 py-3 text-sm text-gentle-red-ink">
          {error}
        </p>
      )}

      <form
        className="sticky bottom-20 z-10 flex items-end gap-2 rounded-2xl border border-lavender/50 bg-surface p-2 shadow-sm sm:bottom-4"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <label htmlFor="assistant-q" className="sr-only">سؤالكم للمساعد</label>
        <textarea
          id="assistant-q"
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(input);
            }
          }}
          rows={1}
          maxLength={1000}
          placeholder="اكتبوا سؤالكم…"
          className="max-h-40 min-h-12 flex-1 resize-none rounded-xl bg-transparent px-3 py-3 text-base focus:outline-none"
        />
        <Button type="submit" size="icon" disabled={busy || !input.trim()} aria-label="إرسال" className="shrink-0 bg-lavender text-text hover:bg-lavender/80">
          {busy ? <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden /> : <Send className="h-5 w-5 -scale-x-100" aria-hidden />}
        </Button>
      </form>
      <p className="flex items-center justify-center gap-1 text-center text-xs text-muted">
        <Info className="h-3.5 w-3.5" aria-hidden />
        المساعد للتوجيه التربوي ولا يغني عن المختص.
      </p>
    </div>
  );
}
