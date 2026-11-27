import { Suspense } from "react";
import { AppHeader, PageSkeleton } from "@/components/app-header";
import { requireRole } from "@/lib/auth";

async function AdminGate({ children }: { children: React.ReactNode }) {
  await requireRole("super_admin");
  return children;
}

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex flex-1 flex-col">
      <AppHeader home="/admin" />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-10">
        <Suspense fallback={<PageSkeleton />}>
          <AdminGate>{children}</AdminGate>
        </Suspense>
      </main>
    </div>
  );
}
