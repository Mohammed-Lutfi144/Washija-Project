import { Suspense } from "react";
import { AdminNav, AdminNavBar } from "@/components/admin-nav";
import { AppHeader } from "@/components/app-header";
import { AdminSkeleton } from "@/components/skeletons";
import { requireRole } from "@/lib/auth";

async function AdminGate({ children }: { children: React.ReactNode }) {
  await requireRole("super_admin");
  return children;
}

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex flex-1 flex-col">
      <AppHeader home="/admin" />
      <Suspense fallback={<AdminNavBar path="" />}>
        <AdminNav />
      </Suspense>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <Suspense fallback={<AdminSkeleton />}>
          <AdminGate>{children}</AdminGate>
        </Suspense>
      </main>
    </div>
  );
}
