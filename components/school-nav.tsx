"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { GraduationCap, LayoutDashboard, Users } from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { href: "/school", label: "لوحة المدرسة", icon: LayoutDashboard, exact: true },
  { href: "/school/teachers", label: "المعلمون", icon: GraduationCap, exact: false },
  { href: "/school/students", label: "الطلاب", icon: Users, exact: false },
];

export function SchoolNav() {
  return <SchoolNavBar path={usePathname()} />;
}

/** شريط تنقل مدير المدرسة. */
export function SchoolNavBar({ path }: { path: string }) {
  return (
    <nav aria-label="تنقل المدرسة" className="border-b border-border bg-surface">
      <ul className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-4 sm:px-6">
        {items.map((it) => {
          const active = it.exact ? path === it.href : path.startsWith(it.href);
          return (
            <li key={it.href}>
              <Link
                href={it.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-12 items-center gap-2 border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors",
                  active ? "border-primary text-primary-ink" : "border-transparent text-muted hover:text-text",
                )}
              >
                <it.icon className="h-4 w-4" aria-hidden />
                {it.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
