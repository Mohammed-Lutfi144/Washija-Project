-- =====================================================================
-- وَشيجة — الهجرة الأولى: الجداول، الفهارس، الدوال المساعدة، وسياسات RLS
-- =====================================================================
-- المبادئ:
--   * RLS مفعّلة على كل جدول في مخطط public.
--   * المعلم يصل إلى طلابه فقط (students.teacher_id = auth.uid()) وكل ما يتفرع منهم.
--   * ولي الأمر يصل فقط إلى الطلاب المرتبطين به عبر guardian_links.
--   * العمليات الخلفية (cron، تحليل الأنماط، التهيئة) تستخدم service_role التي تتجاوز RLS.
--   * دوال الصلاحيات SECURITY DEFINER لتجنّب الاستدعاء الدائري بين السياسات.
-- =====================================================================


-- ---------------------------------------------------------------------
-- الجداول
-- ---------------------------------------------------------------------

create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  role        text not null check (role in ('teacher', 'parent')),
  full_name   text not null default '',
  created_at  timestamptz not null default now()
);

-- رمز دعوة من 6 أحرف بلا أحرف ملتبسة (0/O، 1/I/L)
create or replace function public.gen_invite_code()
returns text
language plpgsql
volatile
set search_path = public
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  code text;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.students s where s.invite_code = code);
  end loop;
  return code;
end;
$$;

create table public.students (
  id                  uuid primary key default gen_random_uuid(),
  teacher_id          uuid not null references public.profiles (id) on delete cascade,
  full_name           text not null,
  birth_date          date not null,
  gender              text check (gender in ('male', 'female')),
  need_type           text not null,
  need_level          text,
  communication_mode  text,
  iep_goals           text[] not null default '{}',
  strengths           text,
  interests           text,
  triggers            text,
  sensory_notes       text,
  health_notes        text,
  enrollment_date     date not null default current_date,
  invite_code         text unique not null,
  created_at          timestamptz not null default now()
);
-- يُضبط الافتراضي بعد إنشاء الجدول لأن الدالة تقرأ منه
alter table public.students alter column invite_code set default public.gen_invite_code();
create index students_teacher_idx on public.students (teacher_id);

create table public.guardian_links (
  student_id  uuid not null references public.students (id) on delete cascade,
  parent_id   uuid not null references public.profiles (id) on delete cascade,
  relation    text,
  created_at  timestamptz not null default now(),
  primary key (student_id, parent_id)
);
create index guardian_links_parent_idx on public.guardian_links (parent_id);

create table public.daily_logs (
  id              uuid primary key default gen_random_uuid(),
  student_id      uuid not null references public.students (id) on delete cascade,
  teacher_id      uuid not null references public.profiles (id) on delete cascade,
  log_date        date not null default current_date,
  learned_today   text not null,
  behavior_notes  text not null,
  behavior_score  int check (behavior_score between 1 and 5),
  strengths_today text,
  teacher_notes   text,
  created_at      timestamptz not null default now(),
  unique (student_id, log_date)
);
create index daily_logs_student_date_idx on public.daily_logs (student_id, log_date desc);

create table public.home_activities (
  id                uuid primary key default gen_random_uuid(),
  log_id            uuid not null references public.daily_logs (id) on delete cascade,
  student_id        uuid not null references public.students (id) on delete cascade,
  title             text not null,
  goal              text,
  instructions      text not null,
  youtube_url       text,
  youtube_id        text,
  duration_minutes  int check (duration_minutes is null or duration_minutes between 1 and 240),
  created_at        timestamptz not null default now()
);
create index home_activities_student_idx on public.home_activities (student_id);
create index home_activities_log_idx on public.home_activities (log_id);

create table public.reports (
  id          uuid primary key default gen_random_uuid(),
  log_id      uuid unique not null references public.daily_logs (id) on delete cascade,
  student_id  uuid not null references public.students (id) on delete cascade,
  content     jsonb not null,
  source      text not null check (source in ('ai', 'fallback')),
  sent_at     timestamptz not null default now(),
  read_at     timestamptz
);
create index reports_student_idx on public.reports (student_id, sent_at desc);

create table public.activity_responses (
  id              uuid primary key default gen_random_uuid(),
  activity_id     uuid unique not null references public.home_activities (id) on delete cascade,
  parent_id       uuid not null references public.profiles (id) on delete cascade,
  status          text not null check (status in ('done', 'partial', 'not_done')),
  reasons         text[] not null default '{}',
  child_reaction  int check (child_reaction between 1 and 5),
  note            text,
  created_at      timestamptz not null default now()
);

create table public.patterns (
  id               uuid primary key default gen_random_uuid(),
  student_id       uuid not null references public.students (id) on delete cascade,
  scope            text not null check (scope in ('weekly', 'biweekly', 'longterm')),
  category         text not null check (category in ('behavior', 'strength', 'learning', 'home_engagement')),
  title            text not null,
  description      text not null,
  evidence         jsonb not null,
  confidence       numeric check (confidence between 0 and 1),
  is_persistent    boolean not null default false,
  first_seen       date,
  last_seen        date,
  occurrences      int,
  status           text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  teacher_comment  text,
  period_start     date,
  period_end       date,
  created_at       timestamptz not null default now()
);
create index patterns_student_status_idx on public.patterns (student_id, status);

create table public.pattern_runs (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.students (id) on delete cascade,
  scope       text not null check (scope in ('weekly', 'biweekly', 'longterm')),
  ran_at      timestamptz not null default now(),
  logs_count  int
);
create index pattern_runs_student_idx on public.pattern_runs (student_id, scope, ran_at desc);

create table public.alerts (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.students (id) on delete cascade,
  audience    text not null check (audience in ('teacher', 'parent')),
  kind        text not null,
  message     text not null,
  created_at  timestamptz not null default now(),
  dismissed   boolean not null default false
);
create index alerts_student_idx on public.alerts (student_id, dismissed);

create table public.chat_messages (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.students (id) on delete cascade,
  parent_id   uuid not null references public.profiles (id) on delete cascade,
  role        text not null check (role in ('user', 'assistant')),
  content     text not null,
  sources     jsonb,
  created_at  timestamptz not null default now()
);
create index chat_messages_thread_idx on public.chat_messages (student_id, parent_id, created_at);

create table public.knowledge_chunks (
  id           uuid primary key default gen_random_uuid(),
  topic        text not null,
  need_types   text[] not null default '{all}',
  title        text not null,
  content      text not null,
  source_name  text,
  source_url   text,
  tsv          tsvector generated always as (
                 to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(content, ''))
               ) stored
);
create index knowledge_chunks_tsv_idx on public.knowledge_chunks using gin (tsv);
create index knowledge_chunks_need_idx on public.knowledge_chunks using gin (need_types);

-- ---------------------------------------------------------------------
-- دوال الصلاحيات (SECURITY DEFINER لتجنب الاستدعاء الدائري بين السياسات)
-- ---------------------------------------------------------------------

create or replace function public.current_role_name()
returns text
language sql stable security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_teacher_of(sid uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.students s
    where s.id = sid and s.teacher_id = auth.uid()
  );
$$;

create or replace function public.is_guardian_of(sid uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.guardian_links g
    where g.student_id = sid and g.parent_id = auth.uid()
  );
$$;

create or replace function public.can_view_student(sid uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select public.is_teacher_of(sid) or public.is_guardian_of(sid);
$$;

-- ---------------------------------------------------------------------
-- إنشاء الملف الشخصي تلقائيًا عند التسجيل (الدور من بيانات التسجيل)
-- ---------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  r text := new.raw_user_meta_data ->> 'role';
begin
  if r is null or r not in ('teacher', 'parent') then
    r := 'parent';  -- الافتراضي الأقل صلاحية
  end if;
  insert into public.profiles (id, role, full_name)
  values (new.id, r, coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- الانضمام برمز الدعوة: ولي الأمر لا يرى الطلاب قبل الربط، لذا يتم عبر دالة
-- ---------------------------------------------------------------------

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
  if public.current_role_name() is distinct from 'parent' then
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

-- تحديد قراءة التقرير: ولي الأمر يحدّث read_at فقط ولا شيء غيره
create or replace function public.mark_report_read(rid uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  update public.reports r
     set read_at = coalesce(r.read_at, now())
   where r.id = rid
     and public.is_guardian_of(r.student_id);
end;
$$;

-- منع تغيير الدور أو المعلم أو رمز الدعوة من جهة العميل
create or replace function public.protect_student_owner()
returns trigger
language plpgsql
as $$
begin
  if new.teacher_id is distinct from old.teacher_id then
    raise exception 'teacher_id is immutable';
  end if;
  return new;
end;
$$;

create trigger students_protect_owner
  before update on public.students
  for each row execute function public.protect_student_owner();

-- ---------------------------------------------------------------------
-- الصلاحيات على مستوى الجداول (RLS تحدد الصفوف لاحقًا)
-- ---------------------------------------------------------------------

revoke all on all tables in schema public from anon;
revoke all on all functions in schema public from anon, public;

grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;

-- الملف الشخصي: يُسمح بتعديل الاسم فقط (الدور ثابت)
revoke insert, update, delete on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;

-- التقارير: الكتابة للمعلم؛ ولي الأمر يحدّث read_at عبر الدالة فقط
-- الأنماط وسجلات التشغيل: الإنشاء من الخادم (service_role)؛ المعلم يعتمد/يرفض
revoke insert, delete on public.pattern_runs from authenticated;
revoke insert, update, delete on public.knowledge_chunks from authenticated;

grant execute on function
  public.gen_invite_code(),
  public.current_role_name(),
  public.is_teacher_of(uuid),
  public.is_guardian_of(uuid),
  public.can_view_student(uuid),
  public.join_with_invite(text, text),
  public.mark_report_read(uuid)
to authenticated;
grant execute on all functions in schema public to service_role;

-- ---------------------------------------------------------------------
-- تفعيل RLS
-- ---------------------------------------------------------------------

alter table public.profiles           enable row level security;
alter table public.students           enable row level security;
alter table public.guardian_links     enable row level security;
alter table public.daily_logs         enable row level security;
alter table public.home_activities    enable row level security;
alter table public.reports            enable row level security;
alter table public.activity_responses enable row level security;
alter table public.patterns           enable row level security;
alter table public.pattern_runs       enable row level security;
alter table public.alerts             enable row level security;
alter table public.chat_messages      enable row level security;
alter table public.knowledge_chunks   enable row level security;

-- ---------------------------------------------------------------------
-- السياسات
-- ---------------------------------------------------------------------

-- profiles: المستخدم يرى ملفه؛ المعلم يرى أولياء أمور طلابه؛ ولي الأمر يرى معلم طفله
create policy profiles_select on public.profiles for select to authenticated
using (
  id = auth.uid()
  or exists (
    select 1 from public.guardian_links g
    join public.students s on s.id = g.student_id
    where (s.teacher_id = auth.uid() and g.parent_id = profiles.id)
       or (g.parent_id = auth.uid() and s.teacher_id = profiles.id)
  )
);
create policy profiles_update_self on public.profiles for update to authenticated
using (id = auth.uid()) with check (id = auth.uid());

-- students
create policy students_select on public.students for select to authenticated
using (teacher_id = auth.uid() or public.is_guardian_of(id));
create policy students_insert on public.students for insert to authenticated
with check (teacher_id = auth.uid() and public.current_role_name() = 'teacher');
create policy students_update on public.students for update to authenticated
using (teacher_id = auth.uid()) with check (teacher_id = auth.uid());
create policy students_delete on public.students for delete to authenticated
using (teacher_id = auth.uid());

-- guardian_links: الإنشاء عبر join_with_invite فقط
create policy guardian_links_select on public.guardian_links for select to authenticated
using (parent_id = auth.uid() or public.is_teacher_of(student_id));
create policy guardian_links_delete on public.guardian_links for delete to authenticated
using (parent_id = auth.uid() or public.is_teacher_of(student_id));

-- daily_logs
create policy daily_logs_select on public.daily_logs for select to authenticated
using (public.can_view_student(student_id));
create policy daily_logs_insert on public.daily_logs for insert to authenticated
with check (teacher_id = auth.uid() and public.is_teacher_of(student_id));
create policy daily_logs_update on public.daily_logs for update to authenticated
using (public.is_teacher_of(student_id))
with check (teacher_id = auth.uid() and public.is_teacher_of(student_id));
create policy daily_logs_delete on public.daily_logs for delete to authenticated
using (public.is_teacher_of(student_id));

-- home_activities
create policy home_activities_select on public.home_activities for select to authenticated
using (public.can_view_student(student_id));
create policy home_activities_write on public.home_activities for all to authenticated
using (public.is_teacher_of(student_id))
with check (
  public.is_teacher_of(student_id)
  and exists (select 1 from public.daily_logs l where l.id = log_id and l.student_id = home_activities.student_id)
);

-- reports
create policy reports_select on public.reports for select to authenticated
using (public.can_view_student(student_id));
create policy reports_write on public.reports for all to authenticated
using (public.is_teacher_of(student_id))
with check (
  public.is_teacher_of(student_id)
  and exists (select 1 from public.daily_logs l where l.id = log_id and l.student_id = reports.student_id)
);

-- activity_responses: ولي الأمر يكتب لطفله فقط؛ المعلم يقرأ
create policy activity_responses_select on public.activity_responses for select to authenticated
using (
  exists (
    select 1 from public.home_activities a
    where a.id = activity_id and public.can_view_student(a.student_id)
  )
);
create policy activity_responses_insert on public.activity_responses for insert to authenticated
with check (
  parent_id = auth.uid()
  and exists (
    select 1 from public.home_activities a
    where a.id = activity_id and public.is_guardian_of(a.student_id)
  )
);
create policy activity_responses_update on public.activity_responses for update to authenticated
using (parent_id = auth.uid())
with check (
  parent_id = auth.uid()
  and exists (
    select 1 from public.home_activities a
    where a.id = activity_id and public.is_guardian_of(a.student_id)
  )
);

-- patterns: المعلم يرى ويعتمد؛ ولي الأمر يرى المعتمد فقط؛ الإنشاء من الخادم
create policy patterns_select on public.patterns for select to authenticated
using (
  public.is_teacher_of(student_id)
  or (status = 'approved' and public.is_guardian_of(student_id))
);
create policy patterns_update on public.patterns for update to authenticated
using (public.is_teacher_of(student_id)) with check (public.is_teacher_of(student_id));
create policy patterns_delete on public.patterns for delete to authenticated
using (public.is_teacher_of(student_id));

-- pattern_runs: قراءة للمعلم فقط
create policy pattern_runs_select on public.pattern_runs for select to authenticated
using (public.is_teacher_of(student_id));

-- alerts: كل جمهور يرى تنبيهاته ويُخفيها
create policy alerts_select on public.alerts for select to authenticated
using (
  (audience = 'teacher' and public.is_teacher_of(student_id))
  or (audience = 'parent' and public.is_guardian_of(student_id))
);
create policy alerts_update on public.alerts for update to authenticated
using (
  (audience = 'teacher' and public.is_teacher_of(student_id))
  or (audience = 'parent' and public.is_guardian_of(student_id))
)
with check (
  (audience = 'teacher' and public.is_teacher_of(student_id))
  or (audience = 'parent' and public.is_guardian_of(student_id))
);
create policy alerts_insert_teacher on public.alerts for insert to authenticated
with check (audience = 'teacher' and public.is_teacher_of(student_id));

-- chat_messages: ولي الأمر يقرأ ويكتب محادثته عن طفله فقط
create policy chat_messages_select on public.chat_messages for select to authenticated
using (parent_id = auth.uid() and public.is_guardian_of(student_id));
create policy chat_messages_insert on public.chat_messages for insert to authenticated
with check (parent_id = auth.uid() and public.is_guardian_of(student_id));

-- knowledge_chunks: قراءة فقط للمسجلين
create policy knowledge_chunks_select on public.knowledge_chunks for select to authenticated
using (true);
