-- A new definition gets a new row. Deactivate its predecessor without rewriting history.
create table public.student_skills (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete restrict,
  skill_key text not null check (skill_key ~ '^[a-z][a-z0-9_]{0,63}$'),
  definition_version integer not null default 1 check (definition_version > 0),
  name text not null check (name ~ '[^[:space:]]'),
  definition text not null check (definition ~ '[^[:space:]]'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (student_id, skill_key, definition_version)
);
create unique index student_skills_one_active
  on public.student_skills (student_id, skill_key) where is_active;

create function private.keep_skill_definition()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (to_jsonb(new) - 'is_active') is distinct from (to_jsonb(old) - 'is_active') then
    raise exception 'Assign a new skill definition version' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.keep_skill_definition() from public, anon, authenticated;
create trigger student_skills_preserve_definition before update on public.student_skills
  for each row execute function private.keep_skill_definition();

create table public.skill_observations (
  id uuid primary key default gen_random_uuid(),
  student_skill_id uuid not null references public.student_skills(id) on delete restrict,
  observer_id uuid not null references public.profiles(id) on delete restrict,
  request_id uuid not null,
  environment text not null check (environment in ('school', 'home')),
  status text not null check (status in ('observed', 'no_opportunity', 'unobserved')),
  -- An integer column would silently round fractional numeric input before CHECK.
  opportunities numeric not null,
  independent numeric not null,
  prompted numeric not null,
  prompt_type text check (prompt_type in ('verbal', 'gesture', 'model', 'other')),
  context text not null check (context ~ '[^[:space:]]'),
  note text check (char_length(note) <= 500),
  observed_on date not null default (now() at time zone 'Asia/Riyadh')::date,
  created_at timestamptz not null default now(),
  unique (observer_id, request_id),
  check (opportunities between 0 and 9007199254740991 and opportunities = trunc(opportunities)),
  check (independent >= 0 and independent = trunc(independent)),
  check (prompted >= 0 and prompted = trunc(prompted)),
  check (independent + prompted <= opportunities),
  check ((status = 'observed') = (opportunities > 0)),
  check ((prompted > 0) = (prompt_type is not null))
);
create index skill_observations_by_skill_env_day
  on public.skill_observations (student_skill_id, environment, observed_on desc, created_at desc);

alter table public.student_skills enable row level security;
alter table public.skill_observations enable row level security;

-- Supabase can grant default table privileges. Only grant the fields submitted by the action.
revoke all on public.student_skills, public.skill_observations from public, anon, authenticated;
grant select on public.student_skills, public.skill_observations to authenticated;
grant insert (student_skill_id, observer_id, request_id, environment, status,
  opportunities, independent, prompted, prompt_type, context, note, observed_on)
  on public.skill_observations to authenticated;

create policy skills_current_relationship on public.student_skills for select to authenticated
  using (private.can_view_student(student_id));

-- Raw notes are private to their author while the student relationship remains valid.
-- The subquery runs with student_skills RLS, including school and account checks.
create policy observations_own on public.skill_observations for select to authenticated
  using (observer_id = (select auth.uid()) and exists (
    select 1 from public.student_skills s where s.id = student_skill_id
  ));

create policy observations_record on public.skill_observations for insert to authenticated
  with check (
    observer_id = (select auth.uid())
    and observed_on = (now() at time zone 'Asia/Riyadh')::date
    and exists (
      select 1 from public.student_skills s
      where s.id = student_skill_id and s.is_active and (
        (environment = 'school' and private.is_teacher_of(s.student_id)) or
        (environment = 'home' and private.is_guardian_of(s.student_id))
      )
    )
  );
