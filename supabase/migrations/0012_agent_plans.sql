-- تشغيلات الوكيل وخطط التجربة (4.1) وانتقالات الاعتماد (5.1).
-- الخادم وحده ينشئ التشغيل والمسودة بمفتاح الخدمة بعد التحقق من علاقة المعلم بالطالب.
-- الإجابة والاعتماد عبر دوال تتحقق من صاحب الجلسة، فلا يفعّل النموذج أو طرف واحد أي تجربة.

create table public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  student_skill_id uuid not null references public.student_skills(id) on delete restrict,
  -- صاحب الحدث الذي شغّل الوكيل (المعلمة أو الأسرة)
  created_by uuid not null references public.profiles(id) on delete restrict,
  trigger text not null check (trigger in ('observation', 'teacher_request', 'family_answer', 'no_reply', 'plan_rejected', 'review_due', 'trial_ended', 'scheduled')),
  -- ما وجده الفحص المجدول مستحقًا
  due text check (due in ('family_answer', 'no_reply', 'review_due', 'trial_ended')),
  check ((trigger = 'scheduled') = (due is not null)),
  -- الحدث نفسه لا يشغّل الوكيل مرتين
  input_key text not null check (char_length(input_key) between 1 and 200),
  status text not null default 'running' check (status in
    ('running', 'question', 'answered', 'drafted', 'no_action', 'handed', 'reviewed', 'closed', 'failed')),
  source text check (source in ('gemini', 'mock', 'fallback', 'rules')),
  reason text check (char_length(reason) <= 40),
  evidence jsonb,
  question jsonb check (question ? 'ar' and question ? 'en'),
  answer text check (answer in ('tv_on', 'busy', 'quiet', 'unsure')),
  -- نص اختياري كتبته الأسرة للمعلمة والوكيل. بيانات غير موثوقة، ولا يدخل سجل الخطوات.
  answer_note text check (char_length(answer_note) <= 200),
  answered_by uuid references public.profiles(id) on delete restrict,
  answered_at timestamptz,
  -- رموز وأعداد وأزمنة فقط
  steps jsonb not null default '[]',
  metrics jsonb,
  parent_run_id uuid references public.agent_runs(id) on delete set null,
  created_at timestamptz not null default now(),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (student_skill_id, input_key),
  check ((status = 'running') = (finished_at is null)),
  check (status in ('running', 'failed') or source is not null),
  check (status <> 'question' or (question is not null and answer is null)),
  check (status <> 'answered' or (question is not null and answer is not null and answered_by is not null and answered_at is not null))
);
create unique index agent_runs_one_question on public.agent_runs (student_skill_id) where status = 'question';
create unique index agent_runs_one_running on public.agent_runs (student_skill_id) where status = 'running';
create index agent_runs_latest on public.agent_runs (student_skill_id, created_at desc);
create index agent_runs_by_actor on public.agent_runs (created_by, started_at desc);

create table public.intervention_plans (
  id uuid primary key default gen_random_uuid(),
  student_skill_id uuid not null references public.student_skills(id) on delete restrict,
  run_id uuid not null unique references public.agent_runs(id) on delete restrict,
  status text not null default 'draft' check (status in
    ('draft', 'teacher_approved', 'family_accepted', 'active', 'rejected', 'revision_requested', 'completed')),
  version integer not null default 1 check (version > 0),
  environment text not null check (environment in ('school', 'home')),
  change text not null check (change in ('reduce_noise', 'help_card', 'same_activity')),
  -- {ar, en}
  hypothesis jsonb not null check (char_length(hypothesis ->> 'ar') between 10 and 400 and char_length(hypothesis ->> 'en') between 10 and 400),
  action jsonb not null check (char_length(action ->> 'ar') between 10 and 400 and char_length(action ->> 'en') between 10 and 400),
  knowledge jsonb not null default '[]',
  baseline jsonb not null,
  review_days integer not null default 7 check (review_days between 3 and 28),
  teacher_approved_at timestamptz,
  teacher_approved_by uuid references public.profiles(id) on delete restrict,
  family_accepted_at timestamptz,
  family_accepted_by uuid references public.profiles(id) on delete restrict,
  -- آخر سبب كتبه إنسان (رفض أو تعديل). بيانات غير موثوقة.
  decision_note text check (char_length(decision_note) <= 300),
  started_on date,
  review_date date,
  outcome jsonb,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  -- لا تجربة نشطة دون الموافقتين، حتى بمفتاح الخدمة
  check (status not in ('teacher_approved', 'family_accepted', 'active', 'completed') or teacher_approved_at is not null),
  check (status not in ('family_accepted', 'active', 'completed') or family_accepted_at is not null),
  check ((status in ('active', 'completed')) = (started_on is not null and review_date is not null)),
  check ((status = 'completed') = (outcome is not null and completed_at is not null))
);
create unique index intervention_plans_one_open on public.intervention_plans (student_skill_id)
  where status in ('draft', 'teacher_approved', 'family_accepted', 'active', 'revision_requested');
create index intervention_plans_latest on public.intervention_plans (student_skill_id, created_at desc);

alter table public.agent_runs enable row level security;
alter table public.intervention_plans enable row level security;
revoke all on public.agent_runs, public.intervention_plans from public, anon, authenticated;
grant select on public.agent_runs, public.intervention_plans to authenticated;
grant select, insert, update, delete on public.agent_runs, public.intervention_plans to service_role;

-- علاقة صاحب الجلسة الحالية بمهارة نشطة، مع فحوص المدرسة والإيقاف
create function private.skill_role(p_skill uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when private.is_teacher_of(s.student_id) then 'teacher'
              when private.is_guardian_of(s.student_id) then 'parent' end
    from public.student_skills s where s.id = p_skill;
$$;
revoke all on function private.skill_role(uuid) from public, anon;
grant execute on function private.skill_role(uuid) to authenticated, service_role;

-- التشغيل (الأدلة والأدوات) للمعلم فقط. الأسرة ترى سؤالها عبر skill_question.
create policy runs_teacher on public.agent_runs for select to authenticated
  using (private.skill_role(student_skill_id) = 'teacher');
-- الأسرة لا ترى المسودة: الخطة تظهر لها بعد اعتماد المعلم، وتختفي إن عادت مسودة.
create policy plans_teacher on public.intervention_plans for select to authenticated
  using (private.skill_role(student_skill_id) = 'teacher');
create policy plans_family on public.intervention_plans for select to authenticated
  using (teacher_approved_at is not null and status <> 'rejected' and private.skill_role(student_skill_id) = 'parent');

create function public.skill_question(p_skill uuid)
returns table (id uuid, question jsonb, answer text, answer_note text, source text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.question, r.answer, r.answer_note, r.source, r.created_at from public.agent_runs r
   where r.student_skill_id = p_skill and private.skill_role(p_skill) = 'parent'
     and r.status in ('question', 'answered')
   order by r.created_at desc limit 1;
$$;

create function public.answer_skill_question(p_run uuid, p_answer text, p_note text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare r public.agent_runs;
begin
  select * into r from public.agent_runs where id = p_run for update;
  if r.id is null or private.skill_role(r.student_skill_id) is distinct from 'parent' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if r.answer is not null and r.answer = p_answer then return r.status; end if;
  if r.status <> 'question' then raise exception 'stale' using errcode = 'P0001'; end if;
  update public.agent_runs
     set answer = p_answer, answer_note = nullif(trim(p_note), ''), answered_by = (select auth.uid()), answered_at = now(), status = 'answered'
   where id = p_run;
  return 'answered';
end;
$$;

-- يحق لأي طرف إيقاف التجربة النشطة (reject).
-- انتقال واحد في كل طلب. p_version يمنع الموافقة على نص تغيّر بعد عرضه.
create function public.decide_plan(p_plan uuid, p_version int, p_decision text, p_note text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  p public.intervention_plans;
  who text;
  target text;
  today date := (now() at time zone 'Asia/Riyadh')::date;
begin
  select * into p from public.intervention_plans where id = p_plan for update;
  who := private.skill_role(p.student_skill_id);
  if p.id is null or who is null or (who = 'parent' and p.teacher_approved_at is null) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p.version <> p_version then raise exception 'stale' using errcode = 'P0001'; end if;

  target := case
    when who = 'teacher' and p_decision = 'approve' and p.status in ('draft', 'teacher_approved') then 'teacher_approved'
    when who = 'teacher' and p_decision = 'reject' and p.status in ('draft', 'teacher_approved', 'family_accepted', 'active', 'revision_requested', 'rejected') then 'rejected'
    when who = 'teacher' and p_decision = 'start' and p.status in ('family_accepted', 'active') then 'active'
    when who = 'parent' and p_decision = 'accept' and p.status in ('teacher_approved', 'family_accepted') then 'family_accepted'
    when who = 'parent' and p_decision = 'reject' and p.status in ('teacher_approved', 'family_accepted', 'active', 'rejected') then 'rejected'
    when who = 'parent' and p_decision = 'revise' and p.status in ('teacher_approved', 'family_accepted', 'revision_requested') then 'revision_requested'
  end;
  if target is null then raise exception 'stale' using errcode = 'P0001'; end if;
  if target = p.status then return target; end if; -- إعادة الطلب نفسه

  update public.intervention_plans set
    status = target,
    teacher_approved_at = case when target = 'teacher_approved' then now() else teacher_approved_at end,
    teacher_approved_by = case when target = 'teacher_approved' then (select auth.uid()) else teacher_approved_by end,
    family_accepted_at = case when target = 'family_accepted' then now()
                              when target in ('revision_requested', 'rejected') then null else family_accepted_at end,
    family_accepted_by = case when target = 'family_accepted' then (select auth.uid())
                              when target in ('revision_requested', 'rejected') then null else family_accepted_by end,
    decision_note = case when target in ('rejected', 'revision_requested') then nullif(trim(p_note), '') else decision_note end,
    started_on = case when target = 'active' then today end,
    review_date = case when target = 'active' then today + review_days end
  where id = p_plan;
  return target;
end;
$$;

-- أي تعديل قبل بدء التجربة يلغي الموافقتين ويعيد الخطة مسودة بإصدار جديد.
-- النص الذي تكتبه المعلمة يُحفظ كما هو في اللغتين.
create function public.revise_plan(p_plan uuid, p_version int, p_hypothesis text, p_action text, p_note text default null)
returns int language plpgsql security definer set search_path = '' as $$
declare p public.intervention_plans;
begin
  select * into p from public.intervention_plans where id = p_plan for update;
  if p.id is null or private.skill_role(p.student_skill_id) is distinct from 'teacher' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p.version <> p_version or p.status not in ('draft', 'teacher_approved', 'family_accepted', 'revision_requested') then
    raise exception 'stale' using errcode = 'P0001';
  end if;
  update public.intervention_plans set
    status = 'draft', version = version + 1, 
    hypothesis = jsonb_build_object('ar', trim(p_hypothesis), 'en', trim(p_hypothesis)),
    action = jsonb_build_object('ar', trim(p_action), 'en', trim(p_action)),
    decision_note = coalesce(nullif(trim(p_note), ''), decision_note),
    teacher_approved_at = null, teacher_approved_by = null, family_accepted_at = null, family_accepted_by = null
  where id = p_plan;
  return p.version + 1;
end;
$$;

revoke all on function public.skill_question(uuid), public.answer_skill_question(uuid, text, text),
  public.decide_plan(uuid, int, text, text), public.revise_plan(uuid, int, text, text, text) from public, anon;
grant execute on function public.skill_question(uuid), public.answer_skill_question(uuid, text, text),
  public.decide_plan(uuid, int, text, text), public.revise_plan(uuid, int, text, text, text) to authenticated;

-- ---------------- اختيار المهارة (المعلمة) ----------------
alter table public.student_skills
  add column goal_percent integer not null default 80 check (goal_percent between 50 and 100),
  add column school_place text check (char_length(school_place) between 1 and 80),
  add column home_place text check (char_length(home_place) between 1 and 80);
-- مهارة مستهدفة واحدة لكل طالب
drop index public.student_skills_one_active;
create unique index student_skills_one_active on public.student_skills (student_id) where is_active;

-- الهدف والأماكن تتغير دون إصدار جديد. التعريف لا يتغير أبدًا، فلا تختلط قياسات مختلفة.
create or replace function private.keep_skill_definition()
returns trigger language plpgsql set search_path = '' as $$
declare editable text[] := array['is_active', 'goal_percent', 'school_place', 'home_place'];
begin
  if (to_jsonb(new) - editable) is distinct from (to_jsonb(old) - editable) then
    raise exception 'Assign a new skill definition version' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- مسار الكتابة الوحيد للمستخدمين. تغيير المهارة يغلق المفتوح منها، ويُرفض أثناء خطة وصلت إلى الأسرة.
create function public.assign_skill(p_student uuid, p_key text, p_name text, p_definition text, p_goal int, p_school_place text default null, p_home_place text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  cur public.student_skills;
  made uuid;
begin
  if not coalesce(private.is_teacher_of(p_student), false) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if char_length(trim(p_name)) not between 3 and 80 or char_length(trim(p_definition)) not between 10 and 400 then
    raise exception 'invalid' using errcode = '23514';
  end if;
  perform 1 from public.students where id = p_student for update; -- إسنادان متزامنان يتتابعان
  select * into cur from public.student_skills where student_id = p_student and is_active;
  if cur.id is not null then
    if cur.skill_key = p_key and cur.name = trim(p_name) and cur.definition = trim(p_definition) then
      update public.student_skills set goal_percent = p_goal, school_place = nullif(trim(p_school_place), ''), home_place = nullif(trim(p_home_place), '')
       where id = cur.id;
      return cur.id;
    end if;
    if exists (select 1 from public.intervention_plans where student_skill_id = cur.id and status in ('teacher_approved', 'family_accepted', 'active')) then
      raise exception 'open_plan' using errcode = 'P0001';
    end if;
    update public.intervention_plans set status = 'rejected' where student_skill_id = cur.id and status in ('draft', 'revision_requested');
    update public.agent_runs set status = 'closed' where student_skill_id = cur.id and status in ('question', 'answered');
    update public.student_skills set is_active = false where id = cur.id;
  end if;
  insert into public.student_skills (student_id, skill_key, definition_version, name, definition, goal_percent, school_place, home_place)
  select p_student, p_key, coalesce(max(definition_version), 0) + 1, trim(p_name), trim(p_definition), p_goal, nullif(trim(p_school_place), ''), nullif(trim(p_home_place), '')
    from public.student_skills where student_id = p_student and skill_key = p_key
  returning id into made;
  return made;
end;
$$;
revoke all on function public.assign_skill(uuid, text, text, text, int, text, text) from public, anon;
grant execute on function public.assign_skill(uuid, text, text, text, int, text, text) to authenticated;
