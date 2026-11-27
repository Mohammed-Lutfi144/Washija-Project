/**
 * فحص الخصوصية على مشروع Supabase الحقيقي بحسابات العرض (قراءة فقط، لا يغيّر بيانات).
 * التشغيل: npm run test:rls:live   (يتطلب تهيئة البيانات التجريبية بـ npm run seed)
 */
import { createClient } from "@supabase/supabase-js";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!, anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, pw = process.env.DEMO_PASSWORD!;
let fails = 0; const check = (n: string, ok: boolean, d = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${n}${d ? "  — " + d : ""}`); };
async function login(email: string) { const c = createClient(url, anon, { auth: { persistSession: false } }); const { error } = await c.auth.signInWithPassword({ email, password: pw }); if (error) throw error; return c; }
const teacher = await login("demo.teacher@washijah-users.example");
const t = await teacher.from("students").select("id, full_name");
check("teacher sees 5 students", t.data?.length === 5, t.data?.map(s => s.full_name).join("، "));
const other = t.data!.find(s => s.full_name === "ليان")!;
const p1 = await login("parent1@demo.washeeja");
const ps = await p1.from("students").select("id, full_name");
check("parent1 sees only their child", ps.data?.length === 1 && ps.data[0].full_name === "سامي", ps.data?.map(s => s.full_name).join());
for (const tb of ["students", "daily_logs", "reports", "home_activities"]) {
  const r = await p1.from(tb).select("*").eq(tb === "students" ? "id" : "student_id", other.id);
  check(`parent1 direct read of ليان's ${tb} → blocked`, (r.data?.length ?? 0) === 0, r.error?.message ?? `${r.data?.length} rows`);
}
const own = await p1.from("daily_logs").select("id", { count: "exact", head: true });
check("parent1 reads own child's 30 logs", own.count === 30, `${own.count}`);
const a = await createClient(url, anon).from("students").select("id");
check("anonymous gets no students", (a.data?.length ?? 0) === 0, a.error?.message ?? "");
const join = await p1.rpc("join_with_invite", { code: "ZZZZZZ", relation: null });
check("invalid invite code rejected", !!join.error, join.error?.message);

for (const fn of ["is_teacher_of", "is_guardian_of", "can_view_student", "current_role_name"]) {
  const r = await p1.rpc(fn as never, fn === "current_role_name" ? {} : ({ sid: other.id } as never));
  check(`helper ${fn} is not exposed via the API`, !!r.error, r.error?.code ?? "callable!");
}
process.exit(fails ? 1 : 0);
