import type { Metadata } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import { connection } from "next/server";
import { Compass, HeartHandshake, LinkIcon } from "lucide-react";
import { redeemInvite } from "@/app/actions/invites";
import { AuthShell, FormNotice } from "@/components/auth-shell";
import { InstallAppBanner } from "@/components/pwa";
import { SubmitButton } from "@/components/submit-button";
import { lookupInvite } from "@/lib/invites";
import { createAdminClient } from "@/lib/supabase/admin";

// عنوان عام: معاينة واتساب لا تكشف اسم الطفل ولا ولي الأمر
export const metadata: Metadata = {
  title: "وَشيجة — دعوة لمتابعة يوم طفلكم",
  description: "رابط دخول خاص من معلم الطفل.",
  robots: { index: false, follow: false },
};

const REASONS: Record<string, string> = {
  used: "استُخدم هذا الرابط من قبل.",
  expired: "انتهت صلاحية هذا الرابط.",
  revoked: "أُنشئ رابط أحدث بدلًا من هذا الرابط.",
  invalid: "هذا الرابط غير صحيح.",
};

/**
 * GET لا يستهلك الرمز أبدًا (معاينات واتساب تفتح الرابط تلقائيًا): يعرض الترحيب وزر الدخول فقط.
 * الاستهلاك يحدث عند الضغط (Server Action = POST).
 */
async function Invite({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const { token } = await params;
  const sp = await searchParams;
  const res = await lookupInvite(createAdminClient(), token);
  const inApp = /WhatsApp|FBAN|FBAV|Instagram|; wv\)/i.test((await headers()).get("user-agent") ?? "");

  if (res.status !== "valid") {
    return (
      <AuthShell title="هذا الرابط لم يعد صالحًا" subtitle={REASONS[res.status]}>
        <div className="surface-tint flex items-start gap-3 rounded-xl bg-primary-soft p-4">
          <LinkIcon className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
          <p>اطلبوا من معلم طفلكم رابط دخول جديدًا، وسيصلكم عبر واتساب خلال لحظات.</p>
        </div>
      </AuthShell>
    );
  }

  const { student, invite } = res;
  return (
    <AuthShell title={`أهلًا ${student.guardian_name || "بكم"}`} subtitle={`متابعة ${student.full_name} في وَشيجة`}>
      {sp.error && <FormNotice>تعذّر الدخول الآن، حاولوا مرة أخرى بعد لحظات.</FormNotice>}
      <div className="surface-tint mb-5 flex items-start gap-3 rounded-xl bg-primary-soft p-4">
        <HeartHandshake className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
        <p className="leading-relaxed">
          {invite.kind === "relogin"
            ? "هذا رابط دخول جديد إلى حسابكم. اضغطوا الزر وستبقون داخلين على هذا الجهاز."
            : "دعاكم المعلم لمتابعة يوم طفلكم: تقرير يومي بسيط، ونشاط منزلي، ومساعد يجيب عن أسئلتكم. لا تحتاجون اسم مستخدم ولا كلمة مرور."}
        </p>
      </div>
      <form action={redeemInvite.bind(null, token)}>
        <SubmitButton size="lg" className="w-full" pendingText="جارٍ الدخول…">
          ادخل إلى وَشيجة
        </SubmitButton>
      </form>
      <p className={inApp ? "mt-4 flex items-start gap-2 rounded-xl bg-warning-soft p-3 text-sm text-warning-ink" : "mt-4 flex items-start gap-2 text-sm text-muted"}>
        <Compass className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        لتبقوا داخلين دائمًا، افتحوا الرابط من متصفح الجوال (مثل Chrome أو Safari) لا من داخل واتساب. الرابط يعمل مرة واحدة.
      </p>
      <InstallAppBanner className="mt-5" />
    </AuthShell>
  );
}

export default function InvitePage(props: PageProps<"/i/[token]">) {
  return (
    <Suspense>
      <Invite params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
