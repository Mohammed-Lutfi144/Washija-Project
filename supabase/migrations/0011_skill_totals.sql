-- مجاميع الملاحظات لكل بيئة دون كشف النص الحر أو هوية الكاتب (3.1).
-- simulated: صفوف العرض الاصطناعية فقط. لا يملك المستخدم كتابة العمود (منح الإدراج في 0010 بالأعمدة).
alter table public.skill_observations add column simulated boolean not null default false;

-- صلاحيات صريحة لمفتاح الخدمة، فلا نعتمد على الصلاحيات الافتراضية للمشروع.
grant select, insert, update, delete on public.student_skills, public.skill_observations to service_role;

-- الإسناد يثبّت المهارة وإصدار تعريفها، فلا تختلط تعريفات مختلفة في المجموع.
create function public.skill_totals(p_skill uuid, p_from date, p_to date)
returns table (environment text, opportunities numeric, independent numeric, prompted numeric, days int, simulated boolean)
language sql stable security definer
set search_path = ''
as $$
  select o.environment, sum(o.opportunities), sum(o.independent), sum(o.prompted),
         count(distinct o.observed_on)::int, bool_or(o.simulated)
    from public.skill_observations o
    join public.student_skills s on s.id = o.student_skill_id
   where o.student_skill_id = p_skill
     and private.can_view_student(s.student_id)
     and o.status = 'observed'
     and o.observed_on between p_from and p_to
   group by o.environment;
$$;
revoke all on function public.skill_totals(uuid, date, date) from public, anon;
grant execute on function public.skill_totals(uuid, date, date) to authenticated;

-- الفحص المجدول يعمل بلا جلسة مستخدم. دالة منفصلة لمفتاح الخدمة وحده، فلا يُضعَف فحص العلاقة أعلاه.
create function public.skill_totals_scheduled(p_skill uuid, p_from date, p_to date)
returns table (environment text, opportunities numeric, independent numeric, prompted numeric, days int, simulated boolean)
language sql stable set search_path = '' as $$
  select o.environment, sum(o.opportunities), sum(o.independent), sum(o.prompted),
         count(distinct o.observed_on)::int, bool_or(o.simulated)
    from public.skill_observations o
   where o.student_skill_id = p_skill and o.status = 'observed' and o.observed_on between p_from and p_to
   group by o.environment;
$$;
revoke all on function public.skill_totals_scheduled(uuid, date, date) from public, anon, authenticated;
grant execute on function public.skill_totals_scheduled(uuid, date, date) to service_role;
