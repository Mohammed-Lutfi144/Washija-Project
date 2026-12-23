# حالة وكيل تعميم المهارات

آخر تحديث: 2026-12-23، بعد المراحل 0–8. التفاصيل في `FINAL-REPORT.md`.

**يعمل ومختبر محليًا بنموذج محاكى:** الرحلة كاملة بالعربية والإنجليزية، والبديل بالقواعد، والعزل، ومنع التكرار، وحد الدقيقة، والصفحات القديمة على قاعدة بلا 0010–0012.

**لم يُختبر:** النسخة الجديدة مع Gemini الحقيقي، وأي قاعدة بعيدة أو نشر على Vercel، وهاتف فعلي.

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

لتشغيل العرض: `ENABLE_SKILL_AGENT=true` و`SKILL_DEMO_MODE=true` و`SKILL_AGENT_MODEL=mock`.
