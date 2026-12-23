# القرارات والخطوات

## قراراتك المسجّلة (2026-12-23)

| البند | قرارك | الحالة |
|---|---|---|
| قاعدة البيانات | 0010–0012 وبيانات خيالية على staging فقط. الإنتاج ممنوع | **متوقف:** لا مفاتيح `STAGING_*` في `.env.local` |
| Gemini | مفتاح تطوير مدفوع، بحد 150 استدعاءً | **متوقف:** لا `GEMINI_API_KEY_DEV` في `.env.local` |
| العرض الحي | Vercel Preview مع staging، ومتغيرات Preview فقط | **متوقف:** يحتاج staging ودخول Vercel |
| سقف الانتظار | يبقى 20 ث حتى القياس الحقيقي | لم يتغير |
| المراجعة التربوية | معلمة تربية خاصة | الملف جاهز: `docs/agent/EDUCATOR-REVIEW.md` |
| الدمج | ليس الآن | لم يُدمج |

## 1. ما أحتاجه منك

ملف `washiga/.env.local` آخر تعديل له 28 نوفمبر، ولا يحتوي أي متغير من التالي. الأرجح أن الحفظ لم يتم أو تم في ملف آخر. لم أستخدم مفاتيح الإنتاج بديلًا عنها.

```
STAGING_SUPABASE_URL=
STAGING_SUPABASE_ANON_KEY=
STAGING_SUPABASE_SERVICE_ROLE_KEY=
STAGING_DEMO_PASSWORD=        # كلمة مرور جديدة، غير كلمة مرور الإنتاج
STAGING_DB_URL=               # من Supabase: Connect ثم Session pooler
GEMINI_API_KEY_DEV=
REAL_GEMINI_BUDGET=150
```

ولـ Vercel: `npm i -g vercel` ثم `vercel login` ثم `vercel link` داخل `washiga`.

## 2. خطوات staging بالضبط

لم تُنفّذ بعد على staging. نُفّذ ما يقابلها على Supabase محلي. كل أمر يمر عبر `with-staging.mjs` يرفض العمل إذا كان العنوان أو المفتاح أو كلمة المرور هي نفسها الخاصة بالإنتاج.

```bash
# 0) تأكد من الهدف. يطبع عنوان المشروع التجريبي فقط
node scripts/with-staging.mjs --check

# 1) الترحيلات. راجع أن معرّف المشروع في STAGING_DB_URL هو المعرّف المطبوع أعلاه
npx supabase db push --db-url "<STAGING_DB_URL>" --dry-run
npx supabase db push --db-url "<STAGING_DB_URL>"

# 2) المعرفة ثم بيانات العرض الخيالية
node scripts/with-staging.mjs node --import tsx scripts/load-knowledge.ts
npm run demo:reset:staging

# 3) العزل بحسابات حقيقية على staging
node scripts/with-staging.mjs node --conditions=react-server --import tsx scripts/test-agent-service.ts
npm run demo:reset:staging
```

المشروع الجديد فارغ، فتطبّق الخطوة 1 الملفات 0001–0012 كلها. الاختبار الأقدم `test-rls-live.mts` يحتاج أيضًا بيانات `scripts/seed.ts`، وسأقرر تشغيله بعد معاينة staging.

## 3. ضبط Preview (بعد البند 2)

لبيئة **Preview** وفرع `feature/skill-agent` فقط:

| المتغير | القيمة |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` و`NEXT_PUBLIC_SUPABASE_ANON_KEY` و`SUPABASE_SERVICE_ROLE_KEY` | قيم staging |
| `DEMO_PASSWORD` | قيمة staging |
| `GEMINI_API_KEY` | **مفتاح التطوير**، لأن التطبيق على Vercel يقرأ هذا الاسم |
| `GEMINI_MODEL` | النموذج المختار بعد القياس |
| `ENABLE_SKILL_AGENT` و`SKILL_DEMO_MODE` | `true` |
| `CRON_SECRET` | قيمة جديدة |

- لا أعرف إلى أي قاعدة تشير متغيرات Preview الحالية. **تحقق منها:** إن كانت مشتركة مع Production فكل Preview يتصل بقاعدة الإنتاج.
- عدّاد الميزانية `REAL_GEMINI_BUDGET` يعمل محليًا فقط. على Preview ضع حد إنفاق للمفتاح في Google.
- إن كانت حماية النشر مفعّلة فلن تفتح اللجنة الرابط دون حساب Vercel.

## 4. الإنتاج لاحقًا (بقرار منك)

1. نسخة احتياطية قابلة للاستعادة، و`ENABLE_SKILL_AGENT` فارغ.
2. `supabase migration list` يجب أن يظهر 0001–0009. إن طُبّقت يدويًا فلن تظهر، ولا تشغّل `db push` قبل ضبط السجل.
3. `db push --dry-run` يجب أن يعرض 0010 و0011 و0012 فقط، ثم `db push`.
4. افتح الصفحات الحالية، ثم فعّل الميزة عندما تقرر. لا تضبط `SKILL_DEMO_MODE` في الإنتاج.

**التراجع:** أفرغ `ENABLE_SKILL_AGENT`. لا تحذف الجداول إن سُجلت فيها ملاحظات.

## 5. قرارات اتخذتها، غيّرها إن أردت

- **عُدّل 0011 و0012 في مكانهما** بدل إضافة 0013، لأنهما لم يُطبَّقا إلا محليًا. إن طُبّقت نسخة أقدم على staging فأعد إنشاء المشروع قبل الخطوات أعلاه.
- **مسار مستقل** `/api/cron/agent` بدل توسيع مهمة الأنماط، حتى لا يوقف خطأ إحداهما الأخرى. موعده 04:00 بتوقيت UTC. مهام `crons` في Vercel تعمل على نشر الإنتاج فقط، ولذلك يوجد زر الفحص في العرض.
- **«التجربة التي انتهت مدتها»** تعني مرور أسبوع بعد موعد المراجعة دون ملاحظات كافية. عندها يُحال القرار إلى المعلمة. وصارت مهلة الملاحظات المتأخرة أسبوعًا بدل أسبوعين.
- **فتح الصفحات لم يعد يشغّل الوكيل.** تظهر الحالة المستحقة على الصفحة، ويكملها الفحص المجدول.
- **مهارة نشطة واحدة لكل طالب.** لا يمكن تغييرها أثناء خطة وصلت إلى الأسرة.
- **«23 سيناريو» صارت 25:** أضفت المهارة المخصصة وبلوغ الهدف. 11 منها تستدعي Gemini، و4 يُصطنع فيها خلل النموذج، والباقي تحسمه القواعد. لذلك لن يكون التقييم الحقيقي 25 استدعاءً، والتقرير يوضح مصدر كل نتيجة.
