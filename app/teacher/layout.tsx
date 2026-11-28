import { Suspense } from "react";
import { AppHeader } from "@/components/app-header";
import { TeacherSkeleton } from "@/components/skeletons";
import { requireRole } from "@/lib/auth";

async function TeacherGate({ children }: { children: React.ReactNode }) {
  await requireRole("teacher");
  return children;
}

export default function TeacherLayout({ children }: LayoutProps<"/teacher">) {
  return (
    <div className="flex flex-1 flex-col">
      <AppHeader home="/teacher" />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-10">
        <Suspense fallback={<TeacherSkeleton />}>
          <TeacherGate>{children}</TeacherGate>
        </Suspense>
      </main>
    </div>
  );
}
