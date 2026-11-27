/** تحليل ملفات knowledge/*.md وتقسيمها إلى مقاطع (~250 كلمة) — دالة نقية تُستخدم في التحميل والاختبار. */

export type KnowledgeMeta = {
  topic: string;
  title: string;
  need_types: string[];
  source_name: string;
  source_url: string;
  review_status: string;
  /** صيغ شائعة يستخدمها الأهل (أفعال ومرادفات) تُفهرس مع النص لتحسين البحث */
  keywords?: string[];
};

export type KnowledgeChunk = {
  topic: string;
  need_types: string[];
  title: string;
  content: string;
  source_name: string;
  source_url: string;
};

const TARGET_WORDS = 250;
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

export function parseFrontmatter(text: string): { meta: KnowledgeMeta; body: string } {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) throw new Error("missing frontmatter");
  const meta: Record<string, string | string[]> = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([a-z_]+):\s*(.*)$/);
    if (!kv) continue;
    const v = kv[2].trim();
    meta[kv[1]] = v.startsWith("[") ? v.slice(1, -1).split(",").map((x) => x.trim()).filter(Boolean) : v;
  }
  for (const k of ["topic", "title", "need_types", "source_name", "source_url", "review_status"]) {
    if (!meta[k]) throw new Error(`frontmatter missing ${k}`);
  }
  return { meta: meta as unknown as KnowledgeMeta, body: m[2].trim() };
}

/** يقسم حسب العناوين (##) ويجمع الأقسام المتجاورة حتى ~250 كلمة؛ كل مقطع يحمل عنوانه. */
export function chunkKnowledge(text: string): { meta: KnowledgeMeta; chunks: KnowledgeChunk[] } {
  const { meta, body } = parseFrontmatter(text);
  const sections = body
    .split(/\n(?=## )/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const h = s.match(/^## (.+)\n?/);
      return { heading: h?.[1].trim() ?? "", text: h ? s.slice(h[0].length).trim() : s };
    });

  const groups: { headings: string[]; text: string }[] = [];
  for (const sec of sections) {
    const last = groups.at(-1);
    if (last && words(last.text) + words(sec.text) <= TARGET_WORDS) {
      last.headings.push(sec.heading);
      last.text += `\n\n${sec.heading ? `${sec.heading}:\n` : ""}${sec.text}`;
    } else {
      groups.push({ headings: [sec.heading], text: `${sec.heading ? `${sec.heading}:\n` : ""}${sec.text}` });
    }
  }

  const chunks = groups.map((g) => ({
    topic: meta.topic,
    need_types: meta.need_types,
    title: g.headings[0] ? `${meta.title} — ${g.headings.filter(Boolean).join("، ")}` : meta.title,
    content: g.text.replace(/\*\*/g, "") + (meta.keywords?.length ? `\n\nكلمات مفتاحية: ${meta.keywords.join("، ")}` : ""),
    source_name: meta.source_name,
    source_url: meta.source_url,
  }));
  return { meta, chunks };
}
