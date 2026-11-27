-- =====================================================================
-- 0002: تقوية أمنية حسب توصيات Supabase Advisor
--   * نقل دوال الصلاحيات المساعدة إلى مخطط private غير المكشوف عبر الـ API
--     (السياسات تشير إليها بالمعرّف الداخلي فتستمر بالعمل دون تعديل).
--   * تثبيت search_path لدالة المشغّل.
-- الدوال المقصود استدعاؤها من العميل (join_with_invite, mark_report_read) تبقى في public.
-- =====================================================================

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

alter function public.current_role_name() set schema private;
alter function public.is_teacher_of(uuid) set schema private;
alter function public.is_guardian_of(uuid) set schema private;
alter function public.can_view_student(uuid) set schema private;

-- can_view_student تستدعي الدالتين الأخريين بالاسم داخل جسمها
create or replace function private.can_view_student(sid uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select private.is_teacher_of(sid) or private.is_guardian_of(sid);
$$;

-- join_with_invite تستدعي current_role_name بالاسم
create or replace function public.join_with_invite(code text, relation text default null)
returns uuid
language plpgsql security definer
set search_path = public
as $$
declare
  sid uuid;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if private.current_role_name() is distinct from 'parent' then
    raise exception 'only_parents_can_join';
  end if;

  select id into sid from public.students
  where invite_code = upper(trim(code));

  if sid is null then
    raise exception 'invalid_invite_code';
  end if;

  insert into public.guardian_links (student_id, parent_id, relation)
  values (sid, auth.uid(), nullif(trim(relation), ''))
  on conflict (student_id, parent_id) do update set relation = excluded.relation;

  return sid;
end;
$$;

create or replace function public.mark_report_read(rid uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  update public.reports r
     set read_at = coalesce(r.read_at, now())
   where r.id = rid
     and private.is_guardian_of(r.student_id);
end;
$$;

alter function public.protect_student_owner() set search_path = public;

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;
