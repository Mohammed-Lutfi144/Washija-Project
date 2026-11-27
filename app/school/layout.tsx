import { Suspense } from "react";
import { AppHeader, PageSkeleton } from "@/components/app-header";
import { SchoolNav, SchoolNavBar } from "@/components/school-nav";
import { requireRole } from "@/lib/auth";

async function SchoolGate({ children }: { children: React.ReactNode }) {
  await requireRole("school_admin");
  return children;
}

export default function SchoolLayout({ children }: LayoutProps<"/school">) {
  return (
    <div className="flex flex-1 flex-col">
      <AppHeader home="/school" />
      <Suspense fallback={<SchoolNavBar path="" />}>
        <SchoolNav />
      </Suspense>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <Suspense fallback={<PageSkeleton />}>
          <SchoolGate>{children}</SchoolGate>
        </Suspense>
      </main>
    </div>
  );
}
