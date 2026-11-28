import { Suspense } from "react";
import { AppHeader } from "@/components/app-header";
import { ParentSkeleton } from "@/components/skeletons";
import { ParentNav, ParentNavBar } from "@/components/parent-nav";
import { ParentPing } from "@/components/parent-ping";
import { InstallAppBanner } from "@/components/pwa";
import { requireRole } from "@/lib/auth";

async function ParentGate({ children }: { children: React.ReactNode }) {
  await requireRole("parent");
  return children;
}

export default function ParentLayout({ children }: LayoutProps<"/parent">) {
  return (
    <div className="flex flex-1 flex-col">
      {/* جلسة ولي الأمر دائمة (PLAN-ACCOUNTS 4-ب): لا زر خروج في واجهته */}
      <AppHeader home="/parent" signOut={false} />
      <ParentPing />
      {/* usePathname بيانات طلب: الغلاف يعرض الشريط نفسه دون تحديد إلى أن يُعرف المسار */}
      <Suspense fallback={<ParentNavBar path="" />}>
        <ParentNav />
      </Suspense>
      {/* مساحة سفلية للشريط الثابت على الجوال */}
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pt-6 pb-28 sm:pt-6 sm:pb-12">
        {/* أندرويد خارج التطبيق فقط */}
        <InstallAppBanner className="mb-5" />
        <Suspense fallback={<ParentSkeleton />}>
          <ParentGate>{children}</ParentGate>
        </Suspense>
      </main>
    </div>
  );
}
