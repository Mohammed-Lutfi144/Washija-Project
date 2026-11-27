"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { countNoun, STUDENTS } from "@/lib/arabic";

/** نقل طلاب المعلم (كلهم أو المختارين) إلى معلم نشط آخر في المدرسة. لا يُحذف معلم عليه طلاب. */
export function TransferPanel({
  students,
  targets,
  action,
}: {
  students: { id: string; full_name: string }[];
  targets: { id: string; full_name: string }[];
  action: (fd: FormData) => Promise<{ error?: string; moved?: number }>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [picked, setPicked] = useState<string[]>(students.map((s) => s.id));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  if (!students.length) return null;
  return (
    <Card>
      <h2 className="flex items-center gap-2 font-semibold">
        <ArrowLeftRight className="h-5 w-5 text-primary" aria-hidden />
        نقل الطلاب إلى معلم آخر
      </h2>
      <p className="mt-1 text-sm text-muted">ينتقل الطالب بملفه وسجله كاملًا، ويستمر أولياء الأمور في المتابعة دون انقطاع.</p>
      {targets.length ? (
        <form
          className="mt-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            start(async () => {
              const r = await action(fd);
              setMsg(r.error ? { ok: false, text: r.error } : { ok: true, text: `نُقل ${countNoun(r.moved ?? 0, STUDENTS)}.` });
              router.refresh();
            });
          }}
        >
          <fieldset>
            <legend className="mb-2 text-sm font-medium">الطلاب</legend>
            <ul className="grid gap-2 sm:grid-cols-2">
              {students.map((s) => (
                <li key={s.id}>
                  <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border px-3">
                    <input
                      type="checkbox"
                      name="students"
                      value={s.id}
                      checked={picked.includes(s.id)}
                      onChange={(e) => setPicked((p) => (e.target.checked ? [...p, s.id] : p.filter((x) => x !== s.id)))}
                      className="h-4 w-4 accent-[var(--primary)]"
                    />
                    {s.full_name}
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
          <label htmlFor="to" className="block text-sm font-medium">إلى المعلم</label>
          <Select id="to" name="to" defaultValue="" required>
            <option value="" disabled>اختر معلمًا نشطًا…</option>
            {targets.map((t) => (
              <option key={t.id} value={t.id}>{t.full_name}</option>
            ))}
          </Select>
          <Button type="submit" disabled={pending || !picked.length}>
            {pending && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />}
            نقل {countNoun(picked.length, STUDENTS)}
          </Button>
          {msg && <p role="status" className={msg.ok ? "text-sm text-success-ink" : "text-sm text-gentle-red-ink"}>{msg.text}</p>}
        </form>
      ) : (
        <p className="mt-3 text-sm text-muted">لا يوجد معلم نشط آخر في المدرسة لنقل الطلاب إليه.</p>
      )}
    </Card>
  );
}
