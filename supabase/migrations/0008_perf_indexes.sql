-- =====================================================================
-- 0008: فهارس الأداء (PLAN-ACCOUNTS المرحلة ز-هـ)
--   CREATE INDEX IF NOT EXISTS فقط: لا حذف ولا تعديل لأي جدول أو سياسة أو فهرس قائم.
--   أُخذت من استعلامات الكود الفعلية ومن مفاتيح أجنبية بلا فهرس (تُبطئ الحذف المتسلسل).
-- طُبّقت على jhxycsxyhujnymsltbus بموافقة صريحة (2026-11-28).
-- =====================================================================

-- ---- استعلامات الصفحات ----
-- /teacher: سجلات اليوم لكل الطلاب (log_date = اليوم)، وأعداد «آخر 7 أيام» للمدرسة والمشرف
create index if not exists daily_logs_log_date_idx on public.daily_logs (log_date);
-- /teacher: أنشطة آخر 21 يومًا مرتبة تنازليًا
create index if not exists home_activities_student_created_idx on public.home_activities (student_id, created_at desc);
create index if not exists home_activities_created_idx on public.home_activities (created_at desc);
-- أعداد الاستجابات والقراءة خلال آخر 7 أيام (لوحتا المدرسة والمشرف)
create index if not exists activity_responses_created_idx on public.activity_responses (created_at);
create index if not exists reports_read_at_idx on public.reports (read_at) where read_at is not null;
-- /teacher: التنبيهات غير المغلقة للمعلم، الأحدث أولًا
create index if not exists alerts_audience_open_idx on public.alerts (audience, created_at desc) where dismissed = false;
-- بطاقة حالة ولي الأمر: كل دعوات الطالب (الفهرس القائم جزئي على غير المستعملة فقط)
create index if not exists parent_invites_student_all_idx on public.parent_invites (student_id);

-- ---- مفاتيح أجنبية بلا فهرس (حذف حساب أو مدرسة يمسح هذه الجداول) ----
create index if not exists daily_logs_teacher_idx on public.daily_logs (teacher_id);
create index if not exists activity_responses_parent_idx on public.activity_responses (parent_id);
create index if not exists chat_messages_parent_idx on public.chat_messages (parent_id);
create index if not exists profiles_created_by_idx on public.profiles (created_by) where created_by is not null;
create index if not exists parent_invites_created_by_idx on public.parent_invites (created_by);
create index if not exists parent_invites_school_idx on public.parent_invites (school_id);
