-- =====================================================================
-- 0004: المدارس والأدوار الأربعة والحسابات (PLAN-ACCOUNTS.md — المرحلة أ)
--   * schools، وتوسيع profiles (الأدوار الأربعة، المدرسة، اسم المستخدم، الإيقاف، تغيير كلمة المرور)
--   * students.school_id (يُضبط تلقائيًا من مدرسة المعلم) + اسم ولي الأمر وصلته
--   * parent_invites و parent_devices (بلا وصول مباشر من العميل) و audit_log
--   * الدور يُقرأ من app_metadata فقط (لا يضبطه إلا مفتاح الخدمة) ← التسجيل العام لا يمنح أي صلاحية
--   * عزل المدارس، وفحص الإيقاف داخل دوال الصلاحيات نفسها
--   * ترحيل: «مدرسة العرض» تضم المعلم والطلاب وأولياء الأمور الحاليين
-- لا تُطبَّق على القاعدة الحقيقية قبل الموافقة الصريحة.
-- =====================================================================

-- ---------------------------------------------------------------------
-- المدارس
-- ---------------------------------------------------------------------
create table public.schools (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  city        text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- profiles: الأدوار الأربعة والحقول الإدارية
-- ---------------------------------------------------------------------
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check check (role in ('super_admin', 'school_admin', 'teacher', 'parent')),
  add column school_id uuid references public.schools (id),
  add column username text unique check (username is null or username ~ '^[a-z0-9._]{4,24}$'),
  add column must_change_password boolean not null default false,
  add column is_active boolean not null default true,
  add column created_by uuid references public.profiles (id);
create index profiles_school_idx on public.profiles (school_id, role);

-- ---------------------------------------------------------------------
-- students: المدرسة واسم ولي الأمر وصلته
-- ---------------------------------------------------------------------
alter table public.students
  add column school_id uuid references public.schools (id),
  add column guardian_name text,
  add column guardian_relation text check (guardian_relation is null or guardian_relation in ('أب', 'أم', 'أخرى'));

-- ---------------------------------------------------------------------
-- ترحيل البيانات الحالية إلى «مدرسة العرض»
-- ---------------------------------------------------------------------
do $$
declare
  demo uuid;
begin
  insert into public.schools (name, city) values ('مدرسة العرض', 'الرياض') returning id into demo;
  update public.profiles set school_id = demo where school_id is null and role in ('teacher', 'parent');
  update public.students set school_id = demo where school_id is null;
  update public.students s
     set guardian_relation = g.relation
    from public.guardian_links g
   where g.student_id = s.id and s.guardian_relation is null and g.relation in ('أب', 'أم', 'أخرى');
end;
$$;

alter table public.students alter column school_id set not null;
create index students_school_idx on public.students (school_id);

-- المشرف الأعلى بلا مدرسة، وكل الأدوار الأخرى تنتمي لمدرسة
alter table public.profiles
  add constraint profiles_school_by_role check ((role = 'super_admin') = (school_id is null));

-- مدرسة الطالب = مدرسة معلمه، وتُضبط تلقائيًا (لا يحتاج كود الإضافة لتمريرها)
create or replace function public.students_set_school()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  teacher_school uuid;
begin
  select school_id into teacher_school from public.profiles where id = new.teacher_id;
  if teacher_school is null then
    raise exception 'teacher_has_no_school';
  end if;
  if new.school_id is null then
    new.school_id := teacher_school;
  elsif new.school_id <> teacher_school then
    raise exception 'student_school_mismatch';
  end if;
  return new;
end;
$$;

create trigger students_set_school
  before insert on public.students
  for each row execute function public.students_set_school();

-- المعلم والمدرسة ثابتان بعد الإنشاء (النقل بين المعلمين يتم من الخادم لاحقًا)
create or replace function public.protect_student_owner()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.teacher_id is distinct from old.teacher_id then
    raise exception 'teacher_id is immutable';
  end if;
  if new.school_id is distinct from old.school_id then
    raise exception 'school_id is immutable';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- دعوات أولياء الأمور، وأجهزتهم، وسجل التدقيق
-- ---------------------------------------------------------------------
create table public.parent_invites (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references public.schools (id),
  student_id  uuid not null references public.students (id) on delete cascade,
  parent_id   uuid references public.profiles (id) on delete cascade,
  kind        text not null check (kind in ('join', 'relogin')),
  token_hash  text unique not null,           -- SHA-256 للرمز؛ الرمز نفسه لا يُخزَّن
  created_by  uuid references public.profiles (id),
  expires_at  timestamptz not null,
  used_at     timestamptz,
  revoked_at  timestamptz,
  created_at  timestamptz not null default now(),
  check (kind = 'join' or parent_id is not null)
);
create index parent_invites_student_idx on public.parent_invites (student_id, kind) where used_at is null and revoked_at is null;

create table public.parent_devices (
  id          uuid primary key default gen_random_uuid(),
  parent_id   uuid not null references public.profiles (id) on delete cascade,
  label       text,
  first_seen  timestamptz not null default now(),
  last_seen   timestamptz not null default now()
);
create index parent_devices_parent_idx on public.parent_devices (parent_id);

create table public.audit_log (
  id           uuid primary key default gen_random_uuid(),
  actor_id     uuid,
  school_id    uuid,
  action       text not null,
  target_type  text,
  target_id    uuid,
  meta         jsonb,                          -- بلا كلمات مرور ولا رموز ولا بيانات أطفال
  created_at   timestamptz not null default now()
);
create index audit_log_created_idx on public.audit_log (created_at desc);
create index audit_log_school_idx on public.audit_log (school_id, created_at desc);

-- ---------------------------------------------------------------------
-- إنشاء الملف الشخصي: الدور والمدرسة واسم المستخدم من app_metadata فقط
-- (app_metadata لا يضبطه إلا مفتاح الخدمة؛ حساب أُنشئ بالتسجيل العام لا يحصل على ملف ولا صلاحية)
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta jsonb := coalesce(new.raw_app_meta_data, '{}'::jsonb);
  r text := meta ->> 'role';
begin
  if r is null or r not in ('super_admin', 'school_admin', 'teacher', 'parent') then
    return new;
  end if;
  insert into public.profiles (id, role, full_name, school_id, username, must_change_password, created_by)
  values (
    new.id,
    r,
    coalesce(nullif(trim(meta ->> 'full_name'), ''), ''),
    nullif(meta ->> 'school_id', '')::uuid,
    nullif(lower(trim(meta ->> 'username')), ''),
    coalesce((meta ->> 'must_change_password')::boolean, false),
    nullif(meta ->> 'created_by', '')::uuid
  );
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- دوال الصلاحيات (مخطط private غير المكشوف): الإيقاف والمدرسة داخل الفحص نفسه
-- ---------------------------------------------------------------------

-- المستخدم الحالي نشط ومدرسته (إن وُجدت) نشطة
create or replace function private.me_active()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.profiles p
      left join public.schools sc on sc.id = p.school_id
     where p.id = auth.uid()
       and p.is_active
       and (p.school_id is null or sc.is_active)
  );
$$;

create or replace function private.current_school_id()
returns uuid
language sql stable security definer
set search_path = public
as $$
  select school_id from public.profiles where id = auth.uid();
$$;

create or replace function private.is_super_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select private.current_role_name() = 'super_admin' and private.me_active();
$$;

create or replace function private.is_school_admin_of(sch uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select private.current_role_name() = 'school_admin'
     and private.current_school_id() = sch
     and private.me_active();
$$;

-- المعلم صاحب الطالب، في مدرسة الطالب نفسها، وحسابه ومدرسته نشطان
create or replace function private.is_teacher_of(sid uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.students s
      join public.profiles p on p.id = s.teacher_id
     where s.id = sid
       and s.teacher_id = auth.uid()
       and p.role = 'teacher'
       and s.school_id = p.school_id
  ) and private.me_active();
$$;

-- المستخدم الحالي معلم نشط في هذه المدرسة (يُستخدم بأعمدة الصف نفسه، فيعمل مع INSERT ... RETURNING)
create or replace function private.is_active_teacher_in(sch uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select private.current_role_name() = 'teacher'
     and private.current_school_id() = sch
     and private.me_active();
$$;

-- ولي الأمر المرتبط بالطالب، من المدرسة نفسها، وحسابه نشط
create or replace function private.is_guardian_of(sid uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.guardian_links g
      join public.students s on s.id = g.student_id
      join public.profiles p on p.id = g.parent_id
     where g.student_id = sid
       and g.parent_id = auth.uid()
       and p.role = 'parent'
       and s.school_id = p.school_id
  ) and private.me_active();
$$;

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;

-- ---------------------------------------------------------------------
-- دالة محدودة لمدير المدرسة: أسماء الطلاب واحتياجهم فقط (لا السجلات ولا الملاحظات الصحية)
-- ---------------------------------------------------------------------
create or replace function public.school_students()
returns table (id uuid, full_name text, need_type text, teacher_id uuid, enrollment_date date)
language sql stable security definer
set search_path = public
as $$
  select s.id, s.full_name, s.need_type, s.teacher_id, s.enrollment_date
    from public.students s
   where private.is_school_admin_of(s.school_id)
   order by s.full_name;
$$;
revoke all on function public.school_students() from public, anon;
grant execute on function public.school_students() to authenticated;

-- الانضمام برمز الدعوة القديم: يبقى لأولياء الأمور المسجَّلين حتى تستبدله روابط الدعوة (المرحلة ب)،
-- مع احترام عزل المدارس
create or replace function public.join_with_invite(code text, relation text default null)
returns uuid
language plpgsql security definer
set search_path = public
as $$
declare
  sid uuid;
  sch uuid;
  my_school uuid;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if private.current_role_name() is distinct from 'parent' or not private.me_active() then
    raise exception 'only_parents_can_join';
  end if;

  select id, school_id into sid, sch from public.students where invite_code = upper(trim(code));
  if sid is null then
    raise exception 'invalid_invite_code';
  end if;

  my_school := private.current_school_id();
  if my_school is distinct from sch then
    raise exception 'invalid_invite_code';
  end if;

  insert into public.guardian_links (student_id, parent_id, relation)
  values (sid, auth.uid(), nullif(trim(relation), ''))
  on conflict (student_id, parent_id) do update set relation = excluded.relation;

  return sid;
end;
$$;

-- ---------------------------------------------------------------------
-- الصلاحيات على الجداول الجديدة
-- ---------------------------------------------------------------------
revoke all on public.schools, public.parent_invites, public.parent_devices, public.audit_log from anon, authenticated;
grant select on public.schools, public.audit_log to authenticated;
grant all on public.schools, public.parent_invites, public.parent_devices, public.audit_log to service_role;

alter table public.schools        enable row level security;
alter table public.parent_invites enable row level security;
alter table public.parent_devices enable row level security;
alter table public.audit_log      enable row level security;
-- parent_invites و parent_devices: لا سياسات للعميل إطلاقًا (كل العمليات من الخادم)

-- ---------------------------------------------------------------------
-- السياسات
-- ---------------------------------------------------------------------

-- schools: المشرف الأعلى يرى الكل؛ غيره يرى مدرسته فقط
create policy schools_select on public.schools for select to authenticated
using (private.is_super_admin() or (id = private.current_school_id() and private.me_active()));

-- audit_log: المشرف الأعلى فقط (الكتابة من الخادم)
create policy audit_log_select on public.audit_log for select to authenticated
using (private.is_super_admin());

-- profiles: النفس؛ المعلم ↔ أولياء أمور طلابه؛ مدير المدرسة ← معلمو ومديرو مدرسته؛ المشرف الأعلى ← الكل
drop policy profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
using (
  id = auth.uid()
  or private.is_super_admin()
  or (role in ('teacher', 'school_admin') and private.is_school_admin_of(school_id))
  or exists (
    select 1 from public.guardian_links g
    join public.students s on s.id = g.student_id
    where (s.teacher_id = auth.uid() and g.parent_id = profiles.id and private.is_teacher_of(s.id))
       or (g.parent_id = auth.uid() and s.teacher_id = profiles.id and private.is_guardian_of(s.id))
  )
);

-- students: المعلم صاحبه وولي الأمر المرتبط فقط (مدير المدرسة عبر school_students() وحدها)
drop policy students_select on public.students;
drop policy students_insert on public.students;
drop policy students_update on public.students;
drop policy students_delete on public.students;
-- سياسات المعلم هنا تفحص أعمدة الصف مباشرة (لا البحث بالمعرّف) حتى تعمل مع INSERT ... RETURNING
create policy students_select on public.students for select to authenticated
using ((teacher_id = auth.uid() and private.is_active_teacher_in(school_id)) or private.is_guardian_of(id));
create policy students_insert on public.students for insert to authenticated
with check (teacher_id = auth.uid() and private.is_active_teacher_in(school_id));
create policy students_update on public.students for update to authenticated
using (teacher_id = auth.uid() and private.is_active_teacher_in(school_id))
with check (teacher_id = auth.uid() and private.is_active_teacher_in(school_id));
create policy students_delete on public.students for delete to authenticated
using (teacher_id = auth.uid() and private.is_active_teacher_in(school_id));

-- guardian_links: ولي أمر نشط يرى روابطه، والمعلم يرى روابط طلابه
drop policy guardian_links_select on public.guardian_links;
drop policy guardian_links_delete on public.guardian_links;
create policy guardian_links_select on public.guardian_links for select to authenticated
using ((parent_id = auth.uid() and private.me_active()) or private.is_teacher_of(student_id));
create policy guardian_links_delete on public.guardian_links for delete to authenticated
using (private.is_teacher_of(student_id));
-- بقية الجداول (السجلات، الأنشطة، التقارير، الاستجابات، الأنماط، التنبيهات، المحادثات) تعتمد على
-- is_teacher_of / is_guardian_of / can_view_student، فترث فحص المدرسة والإيقاف تلقائيًا.
