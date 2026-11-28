"use client";

import { useState } from "react";
import Image from "next/image";
import { Play } from "lucide-react";
import { youTubeEmbedUrl, youTubeThumbUrl } from "@/lib/youtube";

/** معاينة فيديو يوتيوب: صورة مصغّرة تتحول إلى مشغّل مضمّن عند الضغط (youtube-nocookie). */
export function YouTubePreview({ id, title }: { id: string; title?: string }) {
  const [playing, setPlaying] = useState(false);
  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-text/5">
      {playing ? (
        <iframe
          src={`${youTubeEmbedUrl(id)}?autoplay=1&rel=0`}
          title={title ?? "فيديو النشاط"}
          className="absolute inset-0 h-full w-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          // يوتيوب يرفض التضمين بلا Referer (الخطأ 153). بعد الدخول من /i/* يبقى المستند بسياسة no-referrer
          // لأن التنقل إلى /parent داخلي، فنحدد سياسة الإطار نفسه. عبر النطاقات تُرسل الأصل فقط، لا المسار ولا الرمز.
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : (
        <button type="button" onClick={() => setPlaying(true)} className="group absolute inset-0 cursor-pointer" aria-label="تشغيل المعاينة">
          <Image src={youTubeThumbUrl(id)} alt="" fill sizes="(max-width: 640px) 100vw, 600px" className="object-cover" />
          <span className="absolute inset-0 flex items-center justify-center bg-text/10 transition-colors group-hover:bg-text/20">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/95 shadow">
              <Play className="h-6 w-6 translate-x-[-1px] fill-primary text-primary" aria-hidden />
            </span>
          </span>
        </button>
      )}
    </div>
  );
}
