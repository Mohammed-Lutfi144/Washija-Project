"use client";

import { useEffect } from "react";
import { touchParentDevice } from "@/app/actions/invites";

/** يحدّث «آخر ظهور» لجهاز ولي الأمر (الخادم يقيّده بمرة في الساعة). لا يعرض شيئًا. */
export function ParentPing() {
  useEffect(() => {
    touchParentDevice().catch(() => {});
  }, []);
  return null;
}
