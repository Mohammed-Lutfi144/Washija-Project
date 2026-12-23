# حالة وكيل تعميم المهارات

آخر تحديث: 2026-12-23. الوكيل جزء من الموقع الأساسي: https://washijah.vercel.app/demo . ما اختُبر وما بقي في `FINAL-REPORT.md`، والتشغيل والإيقاف في `docs/DECISIONS.md`.

## الملفات الأساسية

| الجزء | الملف |
|---|---|
| قرار الوكيل | `lib/agent/core.ts` |
| القواعد والبديل والحراسة | `lib/agent/rules.ts` |
| النموذج والمحاكاة والعدّاد | `lib/agent/model.ts`، `lib/agent/budget.ts` |
| الحفظ والصلاحيات والتكرار | `lib/agent/service.ts`، `lib/agent/trigger.ts` |
| القياس والنتيجة | `lib/skills/metrics.ts`، `lib/skills/outcome.ts` |
| الإجراءات والنبض | `app/actions/skill-agent.ts`، `app/api/agent/pulse/route.ts` |
| الصفحات | `/demo`، `/teacher/agent`، `/parent/skill` |
| الواجهات واللغتان | `components/skills/`، `lib/i18n/` |
| القاعدة | `supabase/migrations/0010`، `0011`، `0012` |

## الأوامر

| الأمر | الغرض |
|---|---|
| `npm run demo:reset` | إعادة بيانات العرض إلى البداية (محلي فقط) |
| `npm run eval:agent` | التقييم بالمحاكاة. مع `-- --real` ضمن الميزانية |
| `npm run test:agent:e2e -- en main` | رحلة المتصفح |
| `scripts/test-demo-reset.ts` | إعادة العرض وحد الاستدعاءات |
| `scripts/test-skill-failures.mjs` | رسائل الفشل وأزرار الإعادة |

الوكيل مفعّل دون متغيرات. للعرض المحلي بنموذج محاكى: `SKILL_AGENT_MODEL=mock`.
