-- =====================================================================
-- 0003: بحث نصي عربي في قاعدة المعرفة (القسم 8)
--   * ar_normalize: إزالة التشكيل والتطويل، نزع السوابق (ال، وال، بال، كال، فال، لل)،
--     وتوحيد الألف والياء والتاء المربوطة — يُطبَّق على النص المخزن وعلى السؤال معًا.
--   * إعادة توليد tsv على النص المطبَّع.
--   * match_knowledge: يرشّح بنوع الاحتياج (أو 'all') ويرتّب بـ ts_rank، ويعيد أفضل k مقاطع.
-- الدوال SECURITY INVOKER فتبقى سياسات RLS سارية (قراءة للمسجلين فقط).
-- =====================================================================

create or replace function public.ar_normalize(t text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select
    translate(
      regexp_replace(
        regexp_replace(
          -- التشكيل والتطويل
          regexp_replace(coalesce(t, ''), '[ً-ْٰـ]', '', 'g'),
          -- السوابق قبل توحيد الهمزات (حتى لا تُنزع «ال» من كلمات مثل «ألوان»).
          -- نطاقات حروف صريحة لأن [[:alpha:]] تعتمد على إعدادات اللغة في القاعدة
          '(^|[^ء-يa-zA-Z])(وال|بال|كال|فال|لل|ال)([ء-ي]{2,})', '\1\3', 'g'
        ),
        -- علامات الترقيم إلى مسافات
        '[^ء-يa-zA-Z0-9٠-٩[:space:]]', ' ', 'g'
      ),
      'أإآٱىةؤئ',
      'ااااايهوي'
    );
$$;

alter table public.knowledge_chunks drop column tsv;
alter table public.knowledge_chunks
  add column tsv tsvector generated always as (
    to_tsvector('simple', public.ar_normalize(coalesce(title, '') || ' ' || coalesce(content, '')))
  ) stored;
create index if not exists knowledge_chunks_tsv_idx on public.knowledge_chunks using gin (tsv);

create or replace function public.match_knowledge(q text, needs text[], k int default 4)
returns table (id uuid, topic text, title text, content text, source_name text, source_url text, rank real)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  stop text[] := array[
    'من','في','علي','الي','عن','ما','ماذا','كيف','لماذا','هل','متي','اين','هذا','هذه','ذلك','تلك',
    'التي','الذي','ذي','مع','او','ثم','قد','كان','يكون','انا','انت','هو','هي','نحن','لا','لم','لن',
    'ابني','ابنتي','طفلي','ولدي','بنتي','عند','عندما','كل','بعض','اي','اريد','ممكن','يمكن','جدا','شيء'
  ];
  tq text;
begin
  -- كل كلمة + صيغتها دون حرف سابق واحد (و، ب، ل، ف، ك) مثل «بتشنج» ← «تشنج»
  select string_agg(distinct quote_literal(v) || ':*', ' | ')
    into tq
    from regexp_split_to_table(public.ar_normalize(q), '\s+') as w,
         lateral unnest(array[w, case when length(w) >= 4 then regexp_replace(w, '^[وبلفك]', '') end]) as v
   where v is not null and length(v) >= 3 and not (v = any (stop)) and not (w = any (stop));

  if tq is null then
    return;
  end if;

  return query
    select c.id, c.topic, c.title, c.content, c.source_name, c.source_url,
           ts_rank(c.tsv, to_tsquery('simple', tq)) as rank
      from public.knowledge_chunks c
     where c.need_types && (coalesce(needs, '{}') || array['all'])
       and c.tsv @@ to_tsquery('simple', tq)
     order by rank desc
     limit greatest(1, least(k, 10));
end;
$$;

grant execute on function public.ar_normalize(text) to authenticated, service_role;
grant execute on function public.match_knowledge(text, text[], int) to authenticated, service_role;
revoke execute on function public.match_knowledge(text, text[], int) from anon, public;
