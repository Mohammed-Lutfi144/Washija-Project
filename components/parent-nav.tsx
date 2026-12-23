"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarHeart, History, MessageCircleHeart, TrendingUp } from "lucide-react";
import { BothLangs, useLocalized } from "@/components/lang";
import { dict, type Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const items = [
  { href: "/parent", key: "today", icon: CalendarHeart, exact: true, lavender: false },
  { href: "/parent/history", key: "history", icon: History, exact: false, lavender: false },
  { href: "/parent/assistant", key: "assistant", icon: MessageCircleHeart, exact: false, lavender: true },
  { href: "/parent/progress", key: "progress", icon: TrendingUp, exact: false, lavender: false },
] as const;

/** شريط تنقل ولي الأمر يحدد العنصر النشط من المسار الحالي. */
export function ParentNav({ lang }: { lang: Lang }) {
  return <ParentNavBar path={usePathname()} lang={useLocalized(lang)} />;
}

/** شريط تنقل ولي الأمر: سفلي ثابت على الجوال، وأعلى المحتوى على الشاشات الأكبر. */
export function ParentNavBar({ path, lang }: { path: string; lang?: Lang }) {
  const t = dict(lang ?? "ar").nav; // بلا lang: الغلاف الثابت قبل معرفة اللغة
  return (
    <nav
      aria-label={t.label}
      className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:static sm:z-auto sm:mx-auto sm:mt-6 sm:max-w-2xl sm:border-0 sm:bg-transparent sm:px-4 sm:pb-0"
    >
      <ul className="mx-auto grid max-w-2xl grid-cols-4 sm:gap-2">
        {items.map((it) => {
          const active = it.exact ? path === it.href : path.startsWith(it.href);
          return (
            <li key={it.href}>
              <Link
                href={it.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors sm:min-h-12 sm:flex-row sm:rounded-xl sm:text-sm",
                  active
                    ? it.lavender
                      ? "text-lavender-ink sm:bg-lavender-soft"
                      : "text-primary-ink sm:bg-primary-soft"
                    : "text-muted hover:text-text sm:hover:bg-surface",
                )}
              >
                <it.icon className={cn("h-6 w-6 sm:h-5 sm:w-5", it.lavender && "text-lavender-ink", active && !it.lavender && "text-primary")} aria-hidden />
                {lang ? t[it.key] : <BothLangs text={d => d.nav[it.key]} />}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
