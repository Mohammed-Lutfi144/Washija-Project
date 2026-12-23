// القاعدة الحالية للموقع: نسخة احتياطية، وتطبيق 0010–0012، والتراجع عنها. يتطلب Docker وموافقة صريحة.
// node scripts/live-db.mjs check | backup | verify <ملف> | apply <ملف النسخة> | rollback     --ref=<معرّف المشروع>
// demo-reset و demo-test: بيانات عرض الوكيل واختبار العزل، في مدرسة العرض وحدها.
// demo-journey <ar|en> <main|reject|concern|silence> --base=https://washijah.vercel.app [--shots=<مجلد>] [--restart]: الرحلة في المتصفح على الموقع نفسه، بعد إعادة ضبط بيانات العرض (بالزر مع --restart).
// --local يجرّب الخطوات نفسها على Supabase المحلي. لا يطبع كلمة المرور ولا أي بيانات.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { parseEnv } from "node:util";

const IMAGE = "public.ecr.aws/supabase/postgres:17.12.0.012";
const FILES = ["0010_skill_observations", "0011_skill_totals", "0012_agent_plans"].map(f => `supabase/migrations/${f}.sql`);
const args = process.argv.slice(2), local = args.includes("--local");
const [action, file] = args.filter(a => !a.startsWith("--"));
const stop = m => { console.error(m); process.exit(1); };
const env = local ? {} : parseEnv(readFileSync(".env.local", "utf8"));
const ref = local ? "local" : new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
if (!local && !args.includes("--ref=" + ref)) stop("Pass --ref=<project ref> to confirm the target");
const conn = local ? ["-h", "host.docker.internal", "-p", "54322", "-U", "postgres"] : ["-h", "aws-0-ap-northeast-1.pooler.supabase.com", "-p", "5432", "-U", "postgres." + ref];
const dir = join(homedir(), "washijah-backups"); // خارج المستودع: فيها بيانات الموقع
mkdirSync(dir, { recursive: true });

function run(tool, more, { input, mount = dir, capture = false } = {}) {
  const r = spawnSync("docker", ["run", "--rm", "-i", "-e", "PGPASSWORD", ...(local ? [] : ["-e", "PGSSLMODE=require"]), "-v", `${mount}:/b`, "--entrypoint", tool, IMAGE, ...more],
    { input, env: { ...process.env, MSYS_NO_PATHCONV: "1", PGPASSWORD: local ? "postgres" : env.SUPABASE_DB_PASSWORD }, encoding: "utf8", maxBuffer: 1e8 });
  if (r.status !== 0) stop(`${tool} failed:\n${(r.stderr ?? "").replaceAll(ref, "<ref>").slice(0, 1500)}`);
  return capture ? r.stdout.trim() : null;
}
const sql = (query, tx = false) => run("psql", [...conn, "-d", "postgres", "-qAt", "-v", "ON_ERROR_STOP=1", ...(tx ? ["--single-transaction"] : [])], { input: query, capture: true });
const COUNTS = "select string_agg(t || '=' || (xpath('/row/c/text()', query_to_xml('select count(*) c from ' || t, false, true, '')))[1]::text, ' ' order by t) from unnest(array['auth.users','public.activity_responses','public.alerts','public.audit_log','public.chat_messages','public.daily_logs','public.guardian_links','public.home_activities','public.knowledge_chunks','public.parent_devices','public.parent_invites','public.pattern_runs','public.patterns','public.profiles','public.reports','public.schools','public.students']) t";
const installed = () => sql("select count(*) from pg_class where relnamespace='public'::regnamespace and relname in ('student_skills','skill_observations','agent_runs','intervention_plans')");

if (action === "check") console.log(`target ${ref}\nagent tables: ${installed()} of 4\n${sql(COUNTS)}`);
else if (action === "backup") {
  const name = `washijah-${ref}-${new Date().toISOString().replace(/[:.]/g, "-")}.dump`;
  run("pg_dump", [...conn, "-d", "postgres", "-Fc", "--no-owner", "--schema=public", "--schema=private", "--schema=auth", "-f", "/b/" + name]);
  console.log(`backup ${join(dir, name)} (${statSync(join(dir, name)).size} bytes)\n${sql(COUNTS)}`);
} else if (action === "verify") {
  // استعادة فعلية في حاوية مؤقتة ومنفصلة، ثم عدّ الصفوف
  if (!file) stop("Pass the backup file");
  const box = "washijah-restore-check", d = (...a) => spawnSync("docker", a, { encoding: "utf8", env: { ...process.env, MSYS_NO_PATHCONV: "1" } });
  if (d("run", "-d", "--rm", "--name", box, "--network", "none", "-e", "POSTGRES_PASSWORD=x", "-v", `${dirname(resolve(file))}:/b:ro`, IMAGE).status !== 0) stop("could not start the check container");
  try {
    for (let i = 0; ; i++) {
      if (d("exec", box, "psql", "-U", "supabase_admin", "-h", "127.0.0.1", "-d", "postgres", "-c", "select 1").status === 0 && i > 3) break;
      if (i > 60) throw new Error("check container did not start");
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
    }
    d("exec", box, "psql", "-U", "supabase_admin", "-h", "127.0.0.1", "-d", "postgres", "-c", "drop schema if exists auth cascade; drop schema public cascade");
    const r = d("exec", box, "pg_restore", "-U", "supabase_admin", "-h", "127.0.0.1", "-d", "postgres", "--no-owner", "--no-privileges", "/b/" + basename(file));
    const out = d("exec", box, "psql", "-U", "supabase_admin", "-h", "127.0.0.1", "-d", "postgres", "-qAt", "-c", COUNTS);
    console.log(`restore warnings: ${(r.stderr.match(/pg_restore: error/g) ?? []).length}\n${r.stderr.slice(0, 600)}\nrestored ${out.stdout.trim() || out.stderr}`);
  } finally { d("stop", box); }
} else if (action === "apply") {
  if (!file || Date.now() - statSync(file).mtimeMs > 3_600_000) stop("Pass a backup file made in the last hour");
  if (installed() !== "0") stop("The agent tables already exist. Nothing was changed.");
  const before = sql(COUNTS);
  // معاملة واحدة: ينجح الكل أو لا يتغير شيء. لا ينتظر قفلًا أكثر من 5 ثوانٍ، فلا يعطل الموقع
  sql(["set lock_timeout='5s'; set statement_timeout='60s';", ...FILES.map(f => readFileSync(f, "utf8")), "notify pgrst, 'reload schema';"].join("\n"), true);
  const after = sql(COUNTS);
  console.log(`applied, agent tables: ${installed()} of 4\nexisting rows ${before === after ? "unchanged" : "CHANGED (the site may be in use)"}\n${after}`);
} else if (action === "rollback") {
  sql("set lock_timeout='5s';\n" + readFileSync("supabase/rollback/0010-0012_down.sql", "utf8"), true);
  console.log("rolled back, agent tables: " + installed() + " of 4\n" + sql(COUNTS));
} else if (action === "demo-reset" || action === "demo-test" || action === "demo-journey") {
  // السكربتات الوحيدة المسموح لها بالكتابة هنا، وكلها محصورة في مدرسة عرض الوكيل
  if (local) stop("Use npm run demo:reset locally");
  const value = name => args.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3);
  const base = action === "demo-journey" ? new URL(value("base") ?? stop("Pass --base=<site url>")) : null;
  const words = args.filter(a => !a.startsWith("--")).slice(1);
  const script = action === "demo-reset" ? ["scripts/skill-demo.ts", "--baseline", ...(args.includes("--accounts") ? ["--accounts"] : [])] : base ? ["scripts/test-skill-journey.mjs", ...words, ...(args.includes("--restart") ? ["--restart"] : []), ...(value("shots") ? ["--shots", value("shots")] : [])] : ["scripts/test-agent-service.ts"];
  const vars = Object.fromEntries(["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "DEMO_PASSWORD"].map(k => [k, env[k]]));
  const r = spawnSync(process.execPath, ["--conditions=react-server", "--import", "tsx", ...script], { stdio: "inherit", env: { ...process.env, ...vars, LIVE_DB_CONFIRMED_HOST: new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname, ...(base ? { SKILL_BASE_URL: base.origin, SITE_CONFIRMED_HOST: base.hostname } : {}) } });
  process.exit(r.status ?? 1);
} else stop("Usage: check | backup | verify <file> | apply <backup file> | rollback | demo-reset | demo-test | demo-journey");
