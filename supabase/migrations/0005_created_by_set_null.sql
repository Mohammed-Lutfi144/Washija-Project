-- =====================================================================
-- 0005: حذف حساب أنشأ حسابات أخرى لا يُمنع؛ يصبح created_by في الحسابات التابعة null.
-- =====================================================================
alter table public.profiles drop constraint if exists profiles_created_by_fkey;
alter table public.profiles
  add constraint profiles_created_by_fkey foreign key (created_by) references public.profiles (id) on delete set null;
