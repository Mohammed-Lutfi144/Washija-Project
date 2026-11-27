"use server";

import { requireRole } from "@/lib/auth";
import { todayISO } from "@/lib/dates";
import { runRulesSafely } from "@/lib/patterns/rules";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors, responseSchema } from "@/lib/validation";

export type ResponseFormState = { ok?: boolean; error?: string; fields?: Record<string, string> } | null;

/**
 * استجابة ولي الأمر للنشاط المنزلي: تم / جزئيًا / لم يتم + الأسباب + الملاحظة.
 * التعديل مسموح في يوم الاستجابة نفسه فقط. RLS تمنع الاستجابة لطفل آخر.
 */
export async function saveActivityResponse(activityId: string, _: ResponseFormState, formData: FormData): Promise<ResponseFormState> {
  const profile = await requireRole("parent");
  const parsed = responseSchema.safeParse({
    status: formData.get("status"),
    reasons: formData.getAll("reasons").map(String),
    child_reaction: formData.get("child_reaction"),
    note: formData.get("note") ?? "",
  });
  if (!parsed.success) return { error: "أكملوا الاختيار من فضلكم.", fields: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data: existing } = await supabase.from("activity_responses").select("created_at").eq("activity_id", activityId).maybeSingle();
  if (existing && todayISO(new Date(existing.created_at)) !== todayISO()) {
    return { error: "يمكن تعديل الاستجابة في يومها فقط." };
  }

  const { error } = await supabase
    .from("activity_responses")
    .upsert({ activity_id: activityId, parent_id: profile.id, ...parsed.data }, { onConflict: "activity_id" });
  if (error) return { error: "تعذّر الحفظ الآن، حاولوا مرة أخرى." };

  // القواعد الثابتة بعد كل استجابة (مثل 3 أنشطة متتالية «لم يتم»)
  const { data: act } = await supabase.from("home_activities").select("student_id").eq("id", activityId).maybeSingle();
  if (act) await runRulesSafely(act.student_id);
  return { ok: true };
}

/** يسجّل قراءة ولي الأمر للتقرير (يظهر للمعلم «قرأه الأهل»). */
export async function markReportRead(reportId: string): Promise<void> {
  await requireRole("parent");
  const supabase = await createClient();
  await supabase.rpc("mark_report_read", { rid: reportId });
}
