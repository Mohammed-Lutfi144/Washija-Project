-- =====================================================================
-- 0007: روابط دعوة أولياء الأمور وأجهزتهم (PLAN-ACCOUNTS 4-ب و6 — المرحلة ب)
--   parent_invites و parent_devices أُنشئا في 0004 مع RLS وبلا أي سياسة للعميل.
--   هنا ما يلزم للتدفق:
--   * device_hash: بصمة جهاز (SHA-256 لمعرّف عشوائي في ملف ارتباط) لعدّ الأجهزة وتحديث «آخر ظهور»
--     دون تكرار صف لكل دخول. لا يُخزَّن المعرّف نفسه ولا عنوان IP.
--   * فهارس البحث، وتأكيد عدم الوصول المباشر من العميل.
-- طُبّقت على jhxycsxyhujnymsltbus بموافقة صريحة (2026-11-28). 
-- =====================================================================

alter table public.parent_devices add column device_hash text;
create unique index parent_devices_parent_device_uidx on public.parent_devices (parent_id, device_hash);

-- رابط join يُستهلك فيُعرف من دخل به (parent_id)؛ لبطاقة «حالة ولي الأمر»
create index if not exists parent_invites_parent_idx on public.parent_invites (parent_id) where parent_id is not null;

-- تأكيد: لا وصول للعميل إطلاقًا (كل العمليات من الخادم بمفتاح الخدمة)
revoke all on public.parent_invites, public.parent_devices from anon, authenticated;
alter table public.parent_invites enable row level security;
alter table public.parent_devices enable row level security;
