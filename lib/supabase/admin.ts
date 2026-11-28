import "server-only";
import { createClient } from "@supabase/supabase-js";
import { perfFetch } from "@/lib/perf";

/**
 * عميل بصلاحيات الخدمة (يتجاوز RLS).
 * للعمليات الخلفية فقط: المهام المجدولة، تحليل الأنماط، والتهيئة.
 * لا تستورده أبدًا في كود يصل إلى المتصفح.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Supabase admin client is not configured");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: perfFetch("admin") },
  });
}
