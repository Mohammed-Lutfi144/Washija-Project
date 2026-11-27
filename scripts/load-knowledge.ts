/**
 * تحميل قاعدة المعرفة إلى knowledge_chunks (القسم 8).
 * التشغيل: npm run knowledge:load   (يقرأ .env.local، يستخدم مفتاح الخدمة)
 * يعيد تحميل كل موضوع بالكامل (حذف ثم إدراج) فيمكن تشغيله بعد كل تعديل على الملفات.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { chunkKnowledge } from "../lib/knowledge/chunk";

const dir = join(__dirname, "..", "knowledge");

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Missing Supabase env in .env.local");
  const supabase = createClient(url, key, { auth: { persistSession: false } });

  const files = readdirSync(dir).filter((f) => f.endsWith(".md")).sort();
  let total = 0;
  for (const f of files) {
    const { meta, chunks } = chunkKnowledge(readFileSync(join(dir, f), "utf8"));
    const del = await supabase.from("knowledge_chunks").delete().eq("topic", meta.topic);
    if (del.error) throw del.error;
    const ins = await supabase.from("knowledge_chunks").insert(chunks);
    if (ins.error) throw ins.error;
    total += chunks.length;
    console.log(`• ${meta.topic.padEnd(28)} ${chunks.length} chunk(s)  [${meta.need_types.join(", ")}]  ${meta.review_status}`);
  }
  console.log(`\n✓ loaded ${total} chunks from ${files.length} files`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
