import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { needKeysFor } from "./needs";

export type KnowledgeHit = {
  id: string;
  topic: string;
  title: string;
  content: string;
  source_name: string | null;
  source_url: string | null;
  rank: number;
};

/**
 * يجلب أنسب مقاطع المعرفة للسؤال (القسم 8): ترشيح بنوع احتياج الطفل أو 'all'،
 * ثم ترتيب بـ ts_rank على نص عربي مطبَّع (الدالة match_knowledge في 0003).
 */
export async function retrieveKnowledge(
  supabase: SupabaseClient,
  question: string,
  needType: string | null,
  k = 4,
): Promise<KnowledgeHit[]> {
  const { data, error } = await supabase.rpc("match_knowledge", { q: question, needs: needKeysFor(needType), k });
  if (error) {
    console.error("[knowledge] retrieve failed:", error.message);
    return [];
  }
  return (data ?? []) as KnowledgeHit[];
}
