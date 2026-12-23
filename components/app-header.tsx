import Link from "next/link";
import { Suspense } from "react";
import { LogOut } from "lucide-react";
import { signOut } from "@/app/actions/auth";
import { LocalName, SignOutFallback, SignOutLabel } from "@/components/lang";
import { Logo } from "@/components/logo";
import { getProfile } from "@/lib/auth";
import { nameIn } from "@/lib/i18n";
import { getLang } from "@/lib/i18n/server";

async function UserName() {
  const [profile, lang] = await Promise.all([getProfile(), getLang()]);
  return profile?.full_name ? <span className="hidden text-sm text-muted sm:inline"><LocalName name={profile.full_name} en={nameIn(profile.full_name, "en")} lang={lang} /></span> : null;
}

async function SignOut() {
  return <SignOutLabel lang={await getLang()} />;
}

/** الشريط العلوي للمناطق المحمية. */
export function AppHeader({ home, signOut: showSignOut = true }: { home: string; signOut?: boolean }) {
  return (
    <header className="sticky top-0 z-10 border-b border-border bg-surface/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href={home} aria-label="الرئيسية · Home">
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
              <Suspense fallback={<SignOutFallback />}><SignOut /></Suspense>
            </button>
          </form>
          )}
        </div>
      </div>
    </header>
  );
}

/** هيكل تحميل لطيف لمحتوى الصفحات. */
