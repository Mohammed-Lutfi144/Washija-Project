-- =====================================================================
-- 0006: إحصاءات مدير المدرسة ونقل الطلاب (PLAN-ACCOUNTS 5 — المرحلة د)
--   * كل الدوال SECURITY DEFINER تستنتج مدرسة المتصل من auth.uid() (مدير مدرسة نشط فقط)
--     وتُرجع أرقامًا مجمّعة أو أسماء وحالة متابعة — لا نصوص سجلات ولا تقارير ولا ملاحظات صحية ولا محادثات.
--   * transfer_students: الطريق الوحيد لتغيير معلم الطالب (المشغّل يسمح به داخل الدالة فقط).
-- النافذة: آخر 14 يومًا حتى أمس (بتوقيت الرياض)، وأيام الدراسة الأحد–الخميس.
-- لا تُطبَّق على القاعدة الحقيقية قبل الموافقة الصريحة.
-- =====================================================================

-- ---------------------------------------------------------------------
-- أدوات
-- ---------------------------------------------------------------------
create or replace function private.riyadh_today()
returns date
language sql stable
set search_path = ''
as $$
  select (now() at time zone 'Asia/Riyadh')::date;
$$;

create or replace function private.school_days(d_from date, d_to date)
returns setof date
language sql immutable
set search_path = ''
as $$
  select d::date from generate_series(d_from, d_to, interval '1 day') as d
   where extract(dow from d) between 0 and 4;   -- الأحد (0) إلى الخميس (4)
$$;

-- مدرسة المتصل إن كان مدير مدرسة نشطًا، وإلا null
create or replace function private.my_admin_school()
returns uuid
language sql stable security definer
set search_path = public
as $$
  select case when private.current_role_name() = 'school_admin' and private.me_active()
              then private.current_school_id() end;
$$;

-- ---------------------------------------------------------------------
-- لوحة المدرسة (أو لوحة معلم واحد داخلها)
-- ---------------------------------------------------------------------
create or replace function public.school_dashboard(p_teacher uuid default null)
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare
  sch uuid := private.my_admin_school();
  t date := private.riyadh_today() - 1;     -- حتى أمس
  f date := private.riyadh_today() - 14;    -- آخر 14 يومًا
  last3_from date;
  result jsonb;
begin
  if sch is null then
    return null;
  end if;
  if p_teacher is not null and not exists (select 1 from profiles where id = p_teacher and role = 'teacher' and school_id = sch) then
    return null;
  end if;

  select min(d) into last3_from from (select d from private.school_days(t - 10, t) d order by d desc limit 3) x;

  with st as (
    select s.id, s.teacher_id, s.enrollment_date from students s
     where s.school_id = sch and (p_teacher is null or s.teacher_id = p_teacher)
  ),
  days as (select d from private.school_days(t - 41, t) d),
  grid as (
    select st.id as sid, days.d,
           exists (select 1 from daily_logs l where l.student_id = st.id and l.log_date = days.d) as ok
      from st cross join days where days.d >= st.enrollment_date
  ),
  win as (select * from grid where d >= f),
  rep as (
    select count(*) as sent, count(r.read_at) as read from reports r join st on st.id = r.student_id
     where (r.sent_at at time zone 'Asia/Riyadh')::date between f and t
  ),
  act as (
    select count(*) as total,
           count(*) filter (where ar.status = 'done') as done,
           count(*) filter (where ar.status = 'partial') as partial,
           count(*) filter (where ar.status = 'not_done') as not_done
      from home_activities a
      join st on st.id = a.student_id
      join daily_logs l on l.id = a.log_id
      left join activity_responses ar on ar.activity_id = a.id
     where l.log_date between f and t
  ),
  weekly as (
    select (d - extract(dow from d)::int) as week_start, count(*) as expected, count(*) filter (where ok) as documented
      from grid group by 1 order by 1
  )
  select jsonb_build_object(
    'window', jsonb_build_object('from', f, 'to', t),
    'teachers', (select count(*) from profiles where school_id = sch and role = 'teacher' and (p_teacher is null or id = p_teacher)),
    'active_teachers', (select count(*) from profiles where school_id = sch and role = 'teacher' and is_active and (p_teacher is null or id = p_teacher)),
    'students', (select count(*) from st),
    'documentation_rate', (select case when count(*) > 0 then round(count(*) filter (where ok)::numeric / count(*), 3) end from win),
    'documented_days', (select count(*) filter (where ok) from win),
    'expected_days', (select count(*) from win),
    'read_rate', (select case when sent > 0 then round(read::numeric / sent, 3) end from rep),
    'reports_sent', (select sent from rep),
    'completion_rate', (select case when total > 0 then round((done + 0.5 * partial) / total, 3) end from act),
    'activities', (select jsonb_build_object('total', total, 'done', done, 'partial', partial, 'not_done', not_done, 'no_response', total - done - partial - not_done) from act),
    'students_without_logs', (
      select count(*) from st
       where st.enrollment_date <= last3_from
         and not exists (select 1 from daily_logs l where l.student_id = st.id and l.log_date >= last3_from)
    ),
    'parents_not_joined', (select count(*) from st where not exists (select 1 from guardian_links g where g.student_id = st.id)),
    'weekly', (select coalesce(jsonb_agg(jsonb_build_object('week_start', week_start, 'expected', expected, 'documented', documented)), '[]'::jsonb) from weekly)
  ) into result;
  return result;
end;
$$;

-- ---------------------------------------------------------------------
-- أداء المعلمين (صف لكل معلم في مدرسة المتصل)
-- ---------------------------------------------------------------------
create or replace function public.school_teacher_stats(p_teacher uuid default null)
returns table (
  teacher_id uuid, full_name text, username text, is_active boolean, must_change_password boolean,
  students int, documentation_rate numeric, read_rate numeric, completion_rate numeric, last_log date
)
language sql stable security definer
set search_path = public
as $$
  with sch as (select private.my_admin_school() as id),
  win as (select private.riyadh_today() - 14 as f, private.riyadh_today() - 1 as t),
  tch as (
    select p.id, p.full_name, p.username, p.is_active, p.must_change_password
      from profiles p, sch where p.school_id = sch.id and p.role = 'teacher' and (p_teacher is null or p.id = p_teacher)
  ),
  st as (select s.id, s.teacher_id, s.enrollment_date from students s join tch on tch.id = s.teacher_id),
  grid as (
    select st.teacher_id, d.d, exists (select 1 from daily_logs l where l.student_id = st.id and l.log_date = d.d) as ok
      from st, win, private.school_days(win.f, win.t) as d(d) where d.d >= st.enrollment_date
  ),
  doc as (select teacher_id, count(*) as e, count(*) filter (where ok) as n from grid group by 1),
  rep as (
    select st.teacher_id, count(*) as sent, count(r.read_at) as read
      from reports r join st on st.id = r.student_id, win
     where (r.sent_at at time zone 'Asia/Riyadh')::date between win.f and win.t group by 1
  ),
  act as (
    select st.teacher_id, count(*) as total,
           count(*) filter (where ar.status = 'done') as done, count(*) filter (where ar.status = 'partial') as partial
      from home_activities a join st on st.id = a.student_id join daily_logs l on l.id = a.log_id
      left join activity_responses ar on ar.activity_id = a.id, win
     where l.log_date between win.f and win.t group by 1
  )
  select tch.id, tch.full_name, tch.username, tch.is_active, tch.must_change_password,
         (select count(*) from st where st.teacher_id = tch.id)::int,
         case when doc.e > 0 then round(doc.n::numeric / doc.e, 3) end,
         case when rep.sent > 0 then round(rep.read::numeric / rep.sent, 3) end,
         case when act.total > 0 then round((act.done + 0.5 * act.partial) / act.total, 3) end,
         (select max(l.log_date) from daily_logs l join st on st.id = l.student_id where st.teacher_id = tch.id)
    from tch
    left join doc on doc.teacher_id = tch.id
    left join rep on rep.teacher_id = tch.id
    left join act on act.teacher_id = tch.id
   order by tch.full_name;
$$;

-- ---------------------------------------------------------------------
-- الطلاب: الأسماء وحالة المتابعة فقط
-- ---------------------------------------------------------------------
create or replace function public.school_students_status()
returns table (
  id uuid, full_name text, need_type text, teacher_id uuid, teacher_name text,
  last_log date, documented_14 int, expected_14 int, has_guardian boolean
)
language sql stable security definer
set search_path = public
as $$
  with sch as (select private.my_admin_school() as id),
  win as (select private.riyadh_today() - 14 as f, private.riyadh_today() - 1 as t)
  select s.id, s.full_name, s.need_type, s.teacher_id, p.full_name,
         (select max(l.log_date) from daily_logs l where l.student_id = s.id),
         (select count(distinct l.log_date)::int from daily_logs l, win where l.student_id = s.id and l.log_date between greatest(win.f, s.enrollment_date) and win.t),
         (select count(*)::int from win, private.school_days(greatest(win.f, s.enrollment_date), win.t)),
         exists (select 1 from guardian_links g where g.student_id = s.id)
    from students s
    join sch on s.school_id = sch.id
    left join profiles p on p.id = s.teacher_id
   order by s.full_name;
$$;

-- ---------------------------------------------------------------------
-- نقل الطلاب بين معلمين في المدرسة نفسها (مدير المدرسة فقط)
-- ---------------------------------------------------------------------
create or replace function public.protect_student_owner()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- تغيير المعلم مسموح فقط داخل transfer_students (علم محلي للمعاملة)
  if new.teacher_id is distinct from old.teacher_id and coalesce(current_setting('washeeja.transfer', true), '') <> 'on' then
    raise exception 'teacher_id is immutable';
  end if;
  if new.school_id is distinct from old.school_id then
    raise exception 'school_id is immutable';
  end if;
  return new;
end;
$$;

create or replace function public.transfer_students(p_from uuid, p_to uuid, p_students uuid[] default null)
returns int
language plpgsql volatile security definer
set search_path = public
as $$
declare
  sch uuid := private.my_admin_school();
  moved int;
begin
  if sch is null then
    raise exception 'not_authorized';
  end if;
  if p_from = p_to then
    raise exception 'same_teacher';
  end if;
  if not exists (select 1 from profiles where id = p_from and role = 'teacher' and school_id = sch) then
    raise exception 'teacher_not_in_school';
  end if;
  if not exists (select 1 from profiles where id = p_to and role = 'teacher' and school_id = sch and is_active) then
    raise exception 'target_teacher_unavailable';
  end if;

  perform set_config('washeeja.transfer', 'on', true);
  update students set teacher_id = p_to
   where teacher_id = p_from and school_id = sch
     and (p_students is null or id = any (p_students));
  get diagnostics moved = row_count;
  perform set_config('washeeja.transfer', 'off', true);

  insert into audit_log (actor_id, school_id, action, target_type, target_id, meta)
  values (auth.uid(), sch, 'students.transfer', 'profile', p_to, jsonb_build_object('count', moved));
  return moved;
end;
$$;

revoke all on function public.school_dashboard(uuid), public.school_teacher_stats(uuid), public.school_students_status(),
  public.transfer_students(uuid, uuid, uuid[]) from public, anon;
grant execute on function public.school_dashboard(uuid), public.school_teacher_stats(uuid), public.school_students_status(),
  public.transfer_students(uuid, uuid, uuid[]) to authenticated, service_role;
revoke all on function private.riyadh_today(), private.school_days(date, date), private.my_admin_school() from public, anon;
grant execute on function private.riyadh_today(), private.school_days(date, date), private.my_admin_school() to authenticated, service_role;
