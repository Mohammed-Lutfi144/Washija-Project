import { BookOpen, Clock, HeartHandshake, Home, Lightbulb, MessageSquareText, Package, Smile, Star } from "lucide-react";
import { YouTubePreview } from "@/components/youtube-preview";
import { Card } from "@/components/ui/card";
import type { ReportContent } from "@/lib/reports/types";

function Row({ icon: Icon, tone, title, children }: { icon: typeof BookOpen; tone: string; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className={`mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone}`}>
        <Icon className="h-[18px] w-[18px]" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-medium text-muted">{title}</p>
        <p className="mt-0.5 leading-relaxed">{children}</p>
      </div>
    </div>
  );
}

/** بطاقة «يوم الطفل» (القسم 6.4-1). */
export function DaySummaryCard({ content, studentName, dateLabel }: { content: ReportContent; studentName: string; dateLabel: string }) {
  return (
    <Card>
      <p className="text-sm text-muted">{dateLabel}</p>
      <h2 className="mt-1 text-xl font-bold">يوم {studentName}</h2>
      <p className="mt-3 text-lg leading-relaxed">{content.greeting}</p>
      <div className="mt-5 space-y-4">
        <Row icon={BookOpen} tone="bg-sky-soft text-sky-ink" title="ماذا تعلّم">{content.learned}</Row>
        <Row icon={Smile} tone="bg-primary-soft text-primary-ink" title="كيف كان يومه">{content.behavior}</Row>
      </div>
      {content.highlight && (
        <div className="surface-tint mt-5 flex gap-3 rounded-xl bg-accent-soft p-4">
          <Star className="mt-0.5 h-6 w-6 shrink-0 fill-accent text-accent" aria-hidden />
          <div>
            <p className="text-sm font-semibold text-accent-ink">نجمة اليوم</p>
            <p className="mt-0.5 leading-relaxed">{content.highlight}</p>
          </div>
        </div>
      )}
      {content.teacher_message && (
        <div className="mt-5 flex gap-3 border-t border-border pt-4">
          <MessageSquareText className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
          <div>
            <p className="text-sm font-medium text-muted">رسالة المعلم</p>
            <p className="mt-0.5 leading-relaxed">{content.teacher_message}</p>
          </div>
        </div>
      )}
    </Card>
  );
}

/** بطاقة النشاط المنزلي (القسم 6.4-2). */
export function ActivityCard({ content, youtubeId }: { content: ReportContent; youtubeId: string | null }) {
  const a = content.activity;
  if (!a.steps.length) return null;
  return (
    <Card tone="primary">
      <div className="flex items-center gap-2 text-sm font-medium text-primary-ink">
        <Home className="h-4 w-4" aria-hidden />
        النشاط المنزلي
      </div>
      <h2 className="mt-1 text-xl font-bold">{a.title}</h2>
      <p className="mt-1 text-muted">{a.why}</p>

      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        {a.duration_minutes && (
          <span className="inline-flex items-center gap-1 rounded-full bg-surface px-3 py-1">
            <Clock className="h-4 w-4 text-primary" aria-hidden />
            {a.duration_minutes} دقائق
          </span>
        )}
      </div>

      {youtubeId && (
        <div className="mt-4">
          <YouTubePreview id={youtubeId} title={a.title} />
        </div>
      )}

      <ol className="mt-5 space-y-3">
        {a.steps.map((step, i) => (
          <li key={i} className="flex gap-3">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-white">
              {i + 1}
            </span>
            <span className="pt-0.5 leading-relaxed">{step}</span>
          </li>
        ))}
      </ol>

      {a.materials.length > 0 && (
        <div className="mt-5">
          <p className="flex items-center gap-1 text-sm font-medium text-muted">
            <Package className="h-4 w-4" aria-hidden />
            ستحتاجون
          </p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {a.materials.map((m) => (
              <li key={m} className="rounded-full bg-surface px-3 py-1 text-sm">{m}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-5 flex gap-2 rounded-xl bg-surface p-3">
        <Lightbulb className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden />
        <p className="text-sm leading-relaxed"><span className="font-medium">نصيحة: </span>{a.tip}</p>
      </div>
    </Card>
  );
}

export function EncouragementNote({ text }: { text: string }) {
  return (
    <p className="flex items-start gap-2 px-1 text-muted">
      <HeartHandshake className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden />
      {text}
    </p>
  );
}
