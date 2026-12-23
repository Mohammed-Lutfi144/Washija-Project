/**
 * هياكل تحميل خفيفة تشبه شكل الصفحة القادمة (PLAN-ACCOUNTS المرحلة ز-و).
 * تظهر فورًا عند التنقل (loading.tsx) وحول الأقسام البطيئة (Suspense)، فيبدو التنقل فوريًا.
 * لا تقرأ أي بيانات، فتُحمَّل مسبقًا مع الصفحة.
 */
const Bar = ({ className = "" }: { className?: string }) => <div className={`animate-pulse rounded-xl bg-border/60 ${className}`} />;
const Block = ({ className = "" }: { className?: string }) => <div className={`animate-pulse rounded-2xl bg-border/40 ${className}`} />;

function Busy({ children, label = "جارٍ التحميل · Loading" }: { children: React.ReactNode; label?: string }) {
  return (
    <div className="space-y-6" role="status" aria-busy="true" aria-label={label}>
      {children}
    </div>
  );
}

export function TilesSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: count }, (_, i) => (
        <Block key={i} className="h-28" />
      ))}
    </div>
  );
}

export function ListSkeleton({ rows = 4, className = "h-20" }: { rows?: number; className?: string }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }, (_, i) => (
        <Block key={i} className={className} />
      ))}
    </div>
  );
}

export function ChartsSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-2" role="status" aria-busy="true" aria-label="جارٍ تحميل الرسوم">
      <Block className="h-64" />
      <Block className="h-64" />
    </div>
  );
}

export const HeadingSkeleton = () => (
  <div className="flex items-center gap-3">
    <Block className="h-12 w-12" />
    <div className="space-y-2">
      <Bar className="h-7 w-48" />
      <Bar className="h-4 w-64 max-w-[60vw]" />
    </div>
  </div>
);

export function AdminSkeleton() {
  return (
    <Busy>
      <HeadingSkeleton />
      <TilesSkeleton count={4} />
      <ListSkeleton rows={4} className="h-12" />
    </Busy>
  );
}

export function SchoolSkeleton() {
  return (
    <Busy>
      <HeadingSkeleton />
      <TilesSkeleton count={7} />
      <ChartsSkeleton />
    </Busy>
  );
}

export function TeacherSkeleton() {
  return (
    <Busy>
      <div className="space-y-2">
        <Bar className="h-4 w-32" />
        <Bar className="h-8 w-56" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Block className="h-20" />
        <Block className="h-20" />
      </div>
      <ListSkeleton rows={4} className="h-28" />
    </Busy>
  );
}

export function ParentSkeleton() {
  return (
    <Busy>
      <Block className="h-32" />
      <Block className="h-48" />
      <Block className="h-40" />
    </Busy>
  );
}

export function DetailSkeleton() {
  return (
    <Busy>
      <Bar className="h-4 w-24" />
      <HeadingSkeleton />
      <Block className="h-40" />
      <ChartsSkeleton />
    </Busy>
  );
}

/** جسم لوحة المدرسة (بلا العنوان): المربعات والرسوم */
export function DashboardBodySkeleton() {
  return (
    <Busy label="جارٍ تحميل الإحصاءات">
      <TilesSkeleton count={7} />
      <ChartsSkeleton />
    </Busy>
  );
}
