"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, LayoutDashboard, ScrollText } from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { href: "/admin", label: "نظرة عامة", icon: LayoutDashboard, exact: true },
  { href: "/admin/schools", label: "المدارس", icon: Building2, exact: false },
  { href: "/admin/audit", label: "سجل التدقيق", icon: ScrollText, exact: false },
];

export function AdminNav() {
  return <AdminNavBar path={usePathname()} />;
}

/** شريط تنقل المشرف الأعلى. */
export function AdminNavBar({ path }: { path: string }) {
  return (
    <nav aria-label="تنقل المشرف" className="border-b border-border bg-surface">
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
