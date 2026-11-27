import Link from "next/link";
import {
  BookOpenText,
  CalendarHeart,
  GraduationCap,
  HeartHandshake,
  MessageCircleHeart,
  PenLine,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const steps = [
  {
    icon: PenLine,
    title: "المعلم يوثّق اليوم",
    text: "يكتب ما تعلّمه الطالب وسلوكه وتميّزه، ويرسل نشاطًا منزليًا مع فيديو اختياري.",
    tone: "primary" as const,
  },
  {
    icon: Sparkles,
    title: "تقرير يومي بسيط",
    text: "يحوّل الذكاء الاصطناعي كتابة المعلم إلى تقرير دافئ وخطوات واضحة تصل للأهل.",
    tone: "sky" as const,
  },
  {
    icon: HeartHandshake,
    title: "الأهل ينفّذون ويستجيبون",
    text: "ينفّذ ولي الأمر النشاط ويسجّل: تم أو جزئيًا أو لم يتم، مع السبب وملاحظة.",
    tone: "accent" as const,
  },
  {
    icon: MessageCircleHeart,
    title: "مساعد يجيب بعلم ولطف",
    text: "يجيب أسئلة الأهل اعتمادًا على سجل الطفل ومصادر موثوقة، دون تشخيص.",
    tone: "primary" as const,
  },
  {
    icon: TrendingUp,
    title: "أنماط يعتمدها المعلم",
    text: "تحليل دوري يكشف ما يبرع فيه الطفل وما يتكرر، ولا يراه الأهل إلا بعد اعتماد المعلم.",
    tone: "sky" as const,
  },
];

const iconTone = {
  primary: "bg-primary-soft text-primary",
  sky: "bg-sky-soft text-sky",
  accent: "bg-accent-soft text-accent",
};

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-5 sm:px-6">
        <Logo />
        <Link href="/login" className={buttonClasses({ variant: "ghost", className: "h-11 px-4" })}>
          تسجيل الدخول
        </Link>
      </header>

      <main className="flex-1">
        {/* البطل */}
        <section className="mx-auto max-w-5xl px-4 pt-8 pb-14 sm:px-6 sm:pt-16 sm:pb-20">
          <div className="max-w-2xl">
            <Badge tone="primary" className="mb-5">
              <Users className="h-3.5 w-3.5" aria-hidden />
              للتربية الخاصة وذوي الهمم
            </Badge>
            <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl sm:leading-tight">
              حلقة متابعة يومية
              <br />
              <span className="text-primary">تصل المركز بالبيت</span>
            </h1>
            <p className="mt-5 text-lg text-muted sm:text-xl">
              وَشيجة تربط معلم التربية الخاصة بولي أمر الطالب: تقرير يومي بسيط، ونشاط منزلي واضح،
              ومساعد مطمئن يجيب عن أسئلتكم.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/login?demo=teacher" className={buttonClasses({ size: "lg" })}>
                <GraduationCap className="h-5 w-5" aria-hidden />
                ادخل كمعلم
              </Link>
              <Link
                href="/login?demo=parent"
                className={buttonClasses({ variant: "secondary", size: "lg" })}
              >
                <CalendarHeart className="h-5 w-5" aria-hidden />
                ادخل كولي أمر
              </Link>
            </div>
            <p className="mt-3 text-sm text-muted">
              دخول تجريبي سريع بحسابات عرض وبيانات مستعارة، دون تسجيل.
            </p>
          </div>
        </section>

        {/* كيف تعمل */}
        <section className="border-y border-border bg-surface">
          <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 sm:py-20">
            <h2 className="text-2xl font-bold sm:text-3xl">كيف تعمل وَشيجة؟</h2>
            <p className="mt-2 text-muted">خمس خطوات بسيطة تكتمل بها الحلقة كل يوم.</p>

            <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {steps.map((step, i) => (
                <li key={step.title}>
                  <Card className="h-full">
                    <div className="mb-4 flex items-center justify-between">
                      <span
                        className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${iconTone[step.tone]}`}
                      >
                        <step.icon className="h-5 w-5" aria-hidden />
                      </span>
                      <span className="text-sm font-medium text-muted">{i + 1}</span>
                    </div>
                    <CardTitle>{step.title}</CardTitle>
                    <CardDescription className="mt-2 text-base leading-relaxed">
                      {step.text}
                    </CardDescription>
                  </Card>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* لمن */}
        <section className="mx-auto grid max-w-5xl gap-4 px-4 py-14 sm:grid-cols-2 sm:px-6 sm:py-20">
          <Card tone="primary" className="sm:p-8">
            <GraduationCap className="mb-4 h-7 w-7 text-primary" aria-hidden />
            <CardTitle className="text-xl">للمعلم</CardTitle>
            <ul className="mt-3 space-y-2 text-muted">
              <li>توثيق يومي سريع باقتراحات جاهزة.</li>
              <li>يرى قراءة الأهل واستجابتهم للنشاط.</li>
              <li>أنماط مدعومة بالأدلة يعتمدها قبل مشاركتها.</li>
            </ul>
          </Card>
          <Card tone="accent" className="sm:p-8">
            <BookOpenText className="mb-4 h-7 w-7 text-accent" aria-hidden />
            <CardTitle className="text-xl">لولي الأمر</CardTitle>
            <ul className="mt-3 space-y-2 text-muted">
              <li>تقرير يوم طفلك بلغة بسيطة ودافئة.</li>
              <li>نشاط منزلي بخطوات واضحة وفيديو مضمّن.</li>
              <li>مساعد يجيب أسئلتك ويعرف تاريخ طفلك.</li>
            </ul>
          </Card>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-6 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <Logo className="text-base" />
          <p>المساعد للتوجيه التربوي ولا يغني عن المختص.</p>
        </div>
      </footer>
    </div>
  );
}
