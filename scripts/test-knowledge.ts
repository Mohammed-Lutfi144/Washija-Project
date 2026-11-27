/**
 * اختبار البحث النصي العربي محليًا (PGlite): تطبيق كل الهجرات، تحميل ملفات المعرفة، وأسئلة نموذجية.
 * التشغيل: npm run test:knowledge
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { chunkKnowledge } from "../lib/knowledge/chunk";
import { needKeysFor } from "../lib/knowledge/needs";

const root = join(__dirname, "..");
let fails = 0;
const check = (n: string, ok: boolean, d = "") => {
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${n}${d ? `  — ${d}` : ""}`);
};

async function main() {
  const db = new PGlite();
  await db.exec(readFileSync(join(root, "supabase/tests/auth-stub.sql"), "utf8"));
  for (const f of readdirSync(join(root, "supabase/migrations")).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(join(root, "supabase/migrations", f), "utf8"));
  }

  let n = 0;
  for (const f of readdirSync(join(root, "knowledge")).filter((f) => f.endsWith(".md"))) {
    const { chunks } = chunkKnowledge(readFileSync(join(root, "knowledge", f), "utf8"));
    for (const c of chunks) {
      await db.query(
        "insert into knowledge_chunks (topic, need_types, title, content, source_name, source_url) values ($1,$2,$3,$4,$5,$6)",
        [c.topic, c.need_types, c.title, c.content, c.source_name, c.source_url],
      );
      n++;
    }
  }
  console.log(`loaded ${n} chunks`);

  const norm = async (t: string) => (await db.query<{ v: string }>("select public.ar_normalize($1) v", [t])).rows[0].v;
  check("normalizer strips ال and unifies letters", (await norm("الألوانُ والروتين للطفل")) === "الوان روتين طفل", await norm("الألوانُ والروتين للطفل"));
  check("normalizer keeps ال-initial roots intact", (await norm("ألوان")) === "الوان");

  const ask = async (q: string, need: string) =>
    (await db.query<{ topic: string }>("select topic from public.match_knowledge($1, $2, 4)", [q, needKeysFor(need)])).rows.map((r) => r.topic);

  const cases: [string, string, string][] = [
    ["كيف أتعامل مع نوبات الغضب في البيت؟", "توحد", "autism-meltdowns|challenging-behavior-home"],
    ["لماذا يرفض ابني النشاط أحيانًا؟", "توحد", "purposeful-play|positive-reinforcement|challenging-behavior-home|autism"],
    ["ابني يغطي أذنيه من صوت المكنسة", "توحد", "autism-sensory"],
    ["كيف أساعد ابنتي على مسك المقص؟", "متلازمة داون", "down-syndrome-motor"],
    ["ابني لا يركز في الواجبات ويتشتت بسرعة", "فرط حركة وتشتت انتباه", "adhd-focus"],
    ["ابنتي تخلط بين الحروف في القراءة", "صعوبات تعلم", "learning-reading"],
    ["ابني لا يتكلم كثيرًا كيف أشجعه على الكلام؟", "تأخر نطق", "speech-delay"],
    ["ابني لا ينام جيدًا في الليل", "تأخر نطق", "routine-sleep"],
    ["أشعر بالتعب والإرهاق من الرعاية", "صعوبات تعلم", "parent-self-care"],
    ["طفلي أصيب بتشنج ماذا أفعل؟", "توحد", "when-to-see-specialist"],
  ];
  for (const [q, need, expect] of cases) {
    const got = await ask(q, need);
    const re = new RegExp(expect);
    check(`«${q}» → ${expect}`, got.some((t) => re.test(t)), got.join(", ") || "no hits");
  }

  const wrongNeed = await ask("ابني يغطي أذنيه من صوت المكنسة", "صعوبات تعلم");
  check("need filter: autism-only topics not returned for another need", !wrongNeed.some((t) => t.startsWith("autism-")), wrongNeed.join(", "));

  console.log(fails ? `\n${fails} check(s) FAILED` : "\nAll knowledge checks passed");
  process.exit(fails ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
