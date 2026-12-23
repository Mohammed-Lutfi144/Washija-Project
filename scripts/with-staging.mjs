// يشغّل أمرًا بمتغيرات STAGING_* وحدها بدل متغيرات الإنتاج:
// node scripts/with-staging.mjs --check
// node scripts/with-staging.mjs node --conditions=react-server --import tsx scripts/skill-demo.ts --baseline
// SKILL_BASE_URL=<رابط Preview> node scripts/with-staging.mjs node --import tsx scripts/test-skill-journey.mjs en main
// يرفض العمل إن نقص متغير أو كان المشروع هو نفسه مشروع الإنتاج. لا يطبع أي قيمة سرية.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

const file = parseEnv(readFileSync(process.env.STAGING_ENV_FILE ?? ".env.local", "utf8"));
const NAMES = {
  NEXT_PUBLIC_SUPABASE_URL: ["STAGING_NEXT_PUBLIC_SUPABASE_URL", "STAGING_SUPABASE_URL"],
  NEXT_PUBLIC_SUPABASE_ANON_KEY: ["STAGING_NEXT_PUBLIC_SUPABASE_ANON_KEY", "STAGING_SUPABASE_ANON_KEY"],
  SUPABASE_SERVICE_ROLE_KEY: ["STAGING_SUPABASE_SERVICE_ROLE_KEY"],
  DEMO_PASSWORD: ["STAGING_DEMO_PASSWORD"],
};
const env = { ...process.env }, missing = [];
// لا تصل أي قيمة من ملف الإنتاج إلى الأمر
for (const key of Object.keys(file)) delete env[key];
for (const [target, sources] of Object.entries(NAMES)) {
  const value = sources.map(s => file[s]).find(Boolean);
  if (value) env[target] = value; else missing.push(sources.join(" or "));
}
for (const key of ["GEMINI_API_KEY_DEV", "GEMINI_MODEL", "GEMINI_MODEL_ASK", "REAL_GEMINI_BUDGET"]) if (file[key]) env[key] = file[key];
const stop = m => { console.error(m); process.exit(1); };
if (missing.length) stop("Missing in .env.local: " + missing.join(", "));
const host = new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname;
if (!file.NEXT_PUBLIC_SUPABASE_URL) stop("NEXT_PUBLIC_SUPABASE_URL (production) is needed to prove that staging is a different project");
if (host === new URL(file.NEXT_PUBLIC_SUPABASE_URL).hostname) stop("STOP: the staging URL is the production project");
if (env.SUPABASE_SERVICE_ROLE_KEY === file.SUPABASE_SERVICE_ROLE_KEY) stop("STOP: the staging service key is the production key");
if (env.DEMO_PASSWORD === file.DEMO_PASSWORD) stop("STOP: use a different demo password on staging");
env.STAGING_CONFIRMED_HOST = host;
if (process.env.SKILL_BASE_URL) {
  if (!file.NEXT_PUBLIC_APP_URL) stop("NEXT_PUBLIC_APP_URL (production) is needed to prove that the preview is a different site");
  const app = new URL(process.env.SKILL_BASE_URL).hostname;
  // نشر الإنتاج له أيضًا روابط vercel.app أخرى، فنقبل رابط فرع feature وحده (قد يقصّ Vercel الاسم الطويل)
  if (app === new URL(file.NEXT_PUBLIC_APP_URL).hostname || !/-git-feature-[\w-]*\.vercel\.app$/.test(app)) stop("STOP: SKILL_BASE_URL must be the feature/skill-agent branch preview");
  env.PREVIEW_CONFIRMED_HOST = app;
}
console.log("Target: " + host);
const [command, ...args] = process.argv.slice(2);
if (!command || command === "--check") process.exit(0);
const run = spawnSync(command === "node" ? process.execPath : command, args, { stdio: "inherit", env });
process.exit(run.status ?? 1);
