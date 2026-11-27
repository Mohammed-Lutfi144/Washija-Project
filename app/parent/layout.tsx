import { Suspense } from "react";
import { AppHeader, PageSkeleton } from "@/components/app-header";
import { requireRole } from "@/lib/auth";

async function ParentGate({ children }: { children: React.ReactNode }) {
  await requireRole("parent");
  return children;
}

export default function ParentLayout({ children }: LayoutProps<"/parent">) {
  return (
    <div className="flex flex-1 flex-col">
      <AppHeader home="/parent" />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 sm:py-10">
        <Suspense fallback={<PageSkeleton />}>
          <ParentGate>{children}</ParentGate>
        </Suspense>
      </main>
    </div>
  );
}
