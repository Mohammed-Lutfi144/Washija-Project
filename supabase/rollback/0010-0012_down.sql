-- يتراجع عن 0010–0012 كاملة. يعمل داخل معاملة واحدة (psql --single-transaction).
-- يرفض إن وُجدت ملاحظات حقيقية (غير اصطناعية وخارج مدرسة عرض الوكيل)، كي لا تُفقد.
do $$ begin
  if exists (select 1 from public.skill_observations o join public.student_skills k on k.id = o.student_skill_id join public.students s on s.id = k.student_id
              where not o.simulated and s.school_id is distinct from 'a9e27000-0000-4000-8000-000000000001') then
    raise exception 'Real skill observations exist. Back them up before rolling back.';
  end if;
end $$;
drop function public.assign_skill(uuid, text, text, text, int, text, text);
drop function public.revise_plan(uuid, int, text, text, text);
drop function public.decide_plan(uuid, int, text, text);
drop function public.answer_skill_question(uuid, text, text);
drop function public.skill_question(uuid);
drop table public.intervention_plans;
drop table public.agent_runs;
drop function private.skill_role(uuid);
drop function public.skill_totals_scheduled(uuid, date, date);
drop function public.skill_totals(uuid, date, date);
drop table public.skill_observations;
drop table public.student_skills;
drop function private.keep_skill_definition();
notify pgrst, 'reload schema';
