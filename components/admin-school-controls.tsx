"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, LoaderCircle, Power, PowerOff, UserPlus } from "lucide-react";
import type { CreateState, ResetState } from "@/app/actions/admin";
import { CredentialsCard } from "@/components/credentials-card";
import { SchoolAdminForm } from "@/components/school-admin-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export type AdminAccount = { id: string; full_name: string; username: string | null; is_active: boolean; must_change_password: boolean };

/** حساب مدير: إعادة تعيين كلمة المرور (تظهر مرة واحدة) وإيقاف/تفعيل. */
export function AdminAccountRow({
  a,
  reset,
  setActive,
}: {
  a: AdminAccount;
  reset: (id: string) => Promise<ResetState>;
  setActive: (id: string, active: boolean) => Promise<{ error?: string }>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [creds, setCreds] = useState<ResetState>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  return (
    <li className="rounded-2xl border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{a.full_name}</span>
        <span dir="ltr" className="font-mono text-sm text-muted">@{a.username}</span>
        {a.is_active ? <Badge tone="success">نشط</Badge> : <Badge tone="gentle">موقوف</Badge>}
        {a.must_change_password && <Badge tone="warning">لم يغيّر كلمة المرور المؤقتة</Badge>}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {confirm ? (
          <>
            <span className="self-center text-sm">ستُلغى كلمة المرور الحالية. متابعة؟</span>
            <Button
              variant="secondary"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  setConfirm(false);
                  const r = await reset(a.id);
                  if (r && !r.ok) setError(r.error);
                  setCreds(r);
                  router.refresh();
                })
              }
            >
              تأكيد إعادة التعيين
            </Button>
            <Button variant="ghost" onClick={() => setConfirm(false)}>إلغاء</Button>
          </>
        ) : (
          <Button variant="secondary" disabled={pending} onClick={() => setConfirm(true)}>
            <KeyRound className="h-4 w-4" aria-hidden />
            إعادة تعيين كلمة المرور
          </Button>
        )}
        <Button
          variant="ghost"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await setActive(a.id, !a.is_active);
              setError(r.error ?? null);
              router.refresh();
            })
          }
        >
          {pending ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : a.is_active ? <PowerOff className="h-4 w-4" aria-hidden /> : <Power className="h-4 w-4" aria-hidden />}
          {a.is_active ? "إيقاف الحساب" : "تفعيل الحساب"}
        </Button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-gentle-red-ink">{error}</p>}
      {creds?.ok && (
        <div className="mt-4">
          <CredentialsCard c={creds.credentials} title="كلمة مرور جديدة" />
        </div>
      )}
    </li>
  );
}

/** إيقاف المدرسة كلها أو تفعيلها، بتأكيد صريح. */
export function SchoolStatusControl({
  schoolId,
  active,
  setActive,
}: {
  schoolId: string;
  active: boolean;
  setActive: (id: string, active: boolean) => Promise<{ error?: string }>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = () =>
    start(async () => {
      const r = await setActive(schoolId, !active);
      setError(r.error ?? null);
      setConfirm(false);
      router.refresh();
    });

  return (
    <Card tone={active ? "default" : "accent"}>
      <h2 className="font-semibold">حالة المدرسة</h2>
      <p className="mt-1 text-sm text-muted">
        {active
          ? "إيقاف المدرسة يمنع دخول كل حساباتها فورًا (المديرون والمعلمون وأولياء الأمور)، دون حذف أي بيانات."
          : "المدرسة موقوفة: لا يستطيع أي حساب فيها الدخول. التفعيل يعيد الوصول فورًا."}
      </p>
      {confirm ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium">متأكد من إيقاف المدرسة كلها؟</span>
          <Button variant="secondary" disabled={pending} onClick={run}>
            {pending && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />}
            نعم، أوقف المدرسة
          </Button>
          <Button variant="ghost" onClick={() => setConfirm(false)}>إلغاء</Button>
        </div>
      ) : (
        <Button variant={active ? "secondary" : "primary"} className="mt-3" disabled={pending} onClick={() => (active ? setConfirm(true) : run())}>
          {pending ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : active ? <PowerOff className="h-4 w-4" aria-hidden /> : <Power className="h-4 w-4" aria-hidden />}
          {active ? "إيقاف المدرسة" : "تفعيل المدرسة"}
        </Button>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-gentle-red-ink">{error}</p>}
    </Card>
  );
}

/** إضافة مدير آخر للمدرسة (قابل للطي). */
export function AddAdminPanel({ schoolName, action }: { schoolName: string; action: (s: CreateState, fd: FormData) => Promise<CreateState> }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <Button variant="soft" onClick={() => setOpen(true)}>
        <UserPlus className="h-4 w-4" aria-hidden />
        إضافة مدير
      </Button>
    );
  }
  return <SchoolAdminForm action={action} withSchool={false} schoolName={schoolName} submitLabel="إنشاء حساب المدير" />;
}
