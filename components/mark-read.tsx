"use client";

import { useEffect } from "react";
import { markReportRead } from "@/app/actions/responses";

/** يسجّل قراءة التقرير مرة واحدة عند فتحه فعليًا في المتصفح (لا عند الجلب المسبق). */
export function MarkRead({ reportId, alreadyRead }: { reportId: string; alreadyRead: boolean }) {
  useEffect(() => {
    if (!alreadyRead) markReportRead(reportId).catch(() => {});
  }, [reportId, alreadyRead]);
  return null;
}
