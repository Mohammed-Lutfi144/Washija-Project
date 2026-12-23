"use client";

import { useFormStatus } from "react-dom";
import { SlowNotice } from "@/components/skills/failure";
import type { Lang } from "@/lib/i18n";

/** داخل نموذج الدخول: رسالة وزر إن طال الدخول، بدل مؤشر انتظار بلا نهاية. */
export function SignInStatus({ lang }: { lang: Lang }) {
  const { pending } = useFormStatus();
  return pending ? <SlowNotice lang={lang} /> : null;
}
