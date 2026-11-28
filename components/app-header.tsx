import Link from "next/link";
import { Suspense } from "react";
import { LogOut } from "lucide-react";
import { signOut } from "@/app/actions/auth";
import { Logo } from "@/components/logo";
import { getProfile } from "@/lib/auth";

async function UserName() {
  const profile = await getProfile();
  return profile?.full_name ? <span className="hidden text-sm text-muted sm:inline">{profile.full_name}</span> : null;
}

/** الشريط العلوي للمناطق المحمية. */
export function AppHeader({ home, signOut: showSignOut = true }: { home: string; signOut?: boolean }) {
  return (
    <header className="sticky top-0 z-10 border-b border-border bg-surface/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href={home} aria-label="الرئيسية">
          <Logo height={34} priority />
        </Link>
        <div className="flex items-center gap-2">
          <Suspense>
            <UserName />
          </Suspense>
          {showSignOut && (
          <form action={signOut}>
            <button
              type="submit"
              className="inline-flex h-11 items-center gap-2 rounded-xl px-3 text-sm text-muted transition-colors hover:bg-primary-soft hover:text-text"
            >
              <LogOut className="h-4 w-4" aria-hidden />
              خروج
            </button>
          </form>
          )}
        </div>
      </div>
    </header>
  );
}

/** هيكل تحميل لطيف لمحتوى الصفحات. */
export function PageSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="جارٍ التحميل">
      <div className="h-8 w-48 animate-pulse rounded-xl bg-border/60" />
      <div className="h-28 animate-pulse rounded-2xl bg-border/40" />
      <div className="h-28 animate-pulse rounded-2xl bg-border/40" />
    </div>
  );
}
