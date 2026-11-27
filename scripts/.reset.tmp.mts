import { createClient } from "@supabase/supabase-js";
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const { data: s } = await admin.from("students").select("id").eq("full_name", "سامي").single();
const p = await admin.from("patterns").delete().eq("student_id", s!.id).select("id");
const r = await admin.from("pattern_runs").delete().eq("student_id", s!.id).select("id");
console.log(`reset Sami test analysis: ${p.data?.length} patterns, ${r.data?.length} runs`);
