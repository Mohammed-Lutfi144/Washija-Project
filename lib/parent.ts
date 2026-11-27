import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type ParentChild = { id: string; full_name: string };

/**
 * الطفل المرتبط بولي الأمر الحالي (RLS تعيد أطفاله فقط).
 * بلا أطفال ← صفحة الانضمام برمز الدعوة.
 */
export const getChild = cache(async (): Promise<ParentChild> => {
  const supabase = await createClient();
  const { data } = await supabase.from("students").select("id, full_name").order("full_name").limit(1);
  if (!data?.length) redirect("/join");
  return data[0];
});
