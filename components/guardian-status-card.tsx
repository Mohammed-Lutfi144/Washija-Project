"use client";

import { useState, useTransition } from "react";
import { HeartHandshake, Link2, LoaderCircle, Smartphone } from "lucide-react";
import { issueParentLink, type IssueState } from "@/app/actions/invites";
import type { ParentLink } from "@/app/actions/students";
import { ParentInviteCard } from "@/components/parent-invite-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { GuardianStatus } from "@/lib/guardian-status";
import { countNoun } from "@/lib/arabic";

const fmt = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { timeZone: "Asia/Riyadh", day: "numeric", month: "long" });
const fmtTime = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { timeZone: "Asia/Riyadh", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const DEVICES = { one: "جهاز واحد", two: "جهازان", few: "أجهزة", many: "جهازًا" };

/** بطاقة «حالة ولي الأمر» في صفحة الطالب، مع رابط دعوة أو رابط دخول جديد. */
export function GuardianStatusCard({ studentId, guardianName, status }: { studentId: string; guardianName: string | null; status: GuardianStatus }) {
  const [link, setLink] = useState<{ link: ParentLink; regen: () => Promise<IssueState> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const issue = (kind: "join" | "relogin", parentId?: string) =>
    start(async () => {
      const regen = () => issueParentLink(studentId, kind, parentId);
      const r = await regen();
      if (r?.ok) {
        setLink({ link: r.link, regen });
        setError(null);
      } else setError(r?.error ?? "تعذّر إنشاء الرابط.");
    });

  return (
    <Card className="space-y-4">
      <div className="flex items-center gap-2 text-sm font-medium text-muted">
        <HeartHandshake className="h-4 w-4" aria-hidden />
        حالة ولي الأمر
      </div>

      {status.guardians.length ? (
        <ul className="space-y-3">
          {status.guardians.map((g) => (
            <li key={g.parentId} className="rounded-xl bg-bg p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{g.name}</span>
                {g.relation && <Badge>{g.relation}</Badge>}
                {!g.active && <Badge tone="gentle">موقوف</Badge>}
              </div>
              <p className="mt-1 text-sm text-muted">
                دخل بتاريخ {g.joinedAt ? fmt.format(new Date(g.joinedAt)) : "—"} · آخر ظهور {g.lastSeen ? fmtTime.format(new Date(g.lastSeen)) : "—"}
              </p>
              <p className="mt-0.5 flex items-center gap-1 text-sm text-muted">
                <Smartphone className="h-3.5 w-3.5" aria-hidden />
                {g.devices ? countNoun(g.devices, DEVICES) : "لا أجهزة مسجلة بعد"}
              </p>
              <Button variant="soft" className="mt-2" disabled={pending} onClick={() => issue("relogin", g.parentId)}>
                {pending ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <Link2 className="h-4 w-4" aria-hidden />}
                رابط دخول جديد
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <div>
          <p>
            <span className="font-semibold">{guardianName || "ولي الأمر"}</span> لم يدخل بعد.
          </p>
          <p className="mt-1 text-sm text-muted">
            {status.pendingInviteExpires ? `يوجد رابط دعوة صالح حتى ${fmt.format(new Date(status.pendingInviteExpires))}.` : "لا يوجد رابط دعوة صالح حاليًا."}
          </p>
          <Button className="mt-3" disabled={pending} onClick={() => issue("join")}>
            {pending ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <Link2 className="h-4 w-4" aria-hidden />}
            {status.pendingInviteExpires ? "رابط دعوة جديد (يُبطل السابق)" : "إنشاء رابط دعوة"}
          </Button>
        </div>
      )}

      {error && <p role="alert" className="text-sm text-gentle-red-ink">{error}</p>}
      {link && <ParentInviteCard key={link.link.url} link={link.link} regenerate={link.regen} />}
    </Card>
  );
}
