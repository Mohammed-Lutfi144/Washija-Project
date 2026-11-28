-- =====================================================================
-- 0009: دمج استعلامات العدّ في لوحة المشرف الأعلى (PLAN-ACCOUNTS المرحلة ز-د)
--   كانت /admin و/admin/schools تُرسلان 6 طلبات عدّ لكل مدرسة (6 × عدد المدارس).
--   هذه الدالة تعيد الأعداد نفسها لكل المدارس في جولة واحدة.
--   * أعداد مجمّعة فقط: لا أسماء ولا نصوص ولا بيانات أطفال (كما في lib/admin/stats.ts).
--   * security definer لأن المشرف لا يقرأ جداول الأطفال عبر RLS، لذلك تُقيَّد صراحةً
--     بـ private.is_super_admin(): أي دور آخر يحصل على صفر صفوف.
--   * «آخر 7 أيام» بتوقيت الرياض، كما في الكود الحالي.
-- لا تُطبَّق على القاعدة الحقيقية قبل الموافقة الصريحة. حتى تُطبَّق، يعود الكود
-- تلقائيًا إلى طلبات العدّ المنفصلة (lib/admin/stats.ts).
-- =====================================================================

create or replace function public.admin_school_counts(p_school uuid default null)
returns table (
  school_id uuid,
  teachers int,
  admins int,
  students int,
  logs7d int,
  reports_read7d int,
  responses7d int
)
language sql
stable
security definer
set search_path = ''
as $$
  with since as (select private.riyadh_today() - 7 as d)
  select
    s.id,
    (select count(*) from public.profiles p where p.school_id = s.id and p.role = 'teacher')::int,
    (select count(*) from public.profiles p where p.school_id = s.id and p.role = 'school_admin')::int,
    (select count(*) from public.students st where st.school_id = s.id)::int,
    (select count(*) from public.daily_logs l join public.students st on st.id = l.student_id
      where st.school_id = s.id and l.log_date >= (select d from since))::int,
    (select count(*) from public.reports r join public.students st on st.id = r.student_id
      where st.school_id = s.id and r.read_at >= ((select d from since)::timestamp at time zone 'UTC'))::int,
    (select count(*) from public.activity_responses ar
      join public.home_activities h on h.id = ar.activity_id
      join public.students st on st.id = h.student_id
      where st.school_id = s.id and ar.created_at >= ((select d from since)::timestamp at time zone 'UTC'))::int
  from public.schools s
  where private.is_super_admin()
    and (p_school is null or s.id = p_school);
$$;

revoke all on function public.admin_school_counts(uuid) from public, anon;
grant execute on function public.admin_school_counts(uuid) to authenticated, service_role;
