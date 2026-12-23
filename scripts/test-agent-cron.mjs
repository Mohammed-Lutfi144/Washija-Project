// مسار الفحص المجدول عبر HTTP على خادم محلي: node --env-file=.env.local scripts/test-agent-cron.mjs [disabled|no-schema]
import assert from "node:assert/strict";
const base = process.env.SKILL_BASE_URL ?? "http://127.0.0.1:3100";
assert(["127.0.0.1", "localhost"].includes(new URL(base).hostname), "Local only");
const get = authorization => fetch(base + "/api/cron/agent", { headers: authorization ? { authorization } : {} });
for (const bad of [null, "Bearer ", "Bearer wrong", "Bearer undefined"]) assert.equal((await get(bad)).status, 401);
const res = await get(`Bearer ${process.env.CRON_SECRET}`), body = await res.json();
const mode = process.argv[2];
// ميزة مشغّلة على قاعدة بلا جداولها خطأ إعداد: يظهر فاشلًا في سجل المهام المجدولة، دون تفاصيل في الرد
assert.equal(res.status, mode === "no-schema" ? 500 : 200);
if (mode === "no-schema") assert.deepEqual(body, { error: "failed" });
else if (mode === "disabled") assert.deepEqual(body, { skipped: "disabled" });
else assert.deepEqual([typeof body.checked, body.left], ["number", 0]);
assert(!/[ء-ي]/.test(JSON.stringify(body)));
console.log("Cron route passed", JSON.stringify(body));
