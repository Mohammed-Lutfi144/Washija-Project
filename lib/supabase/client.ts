import { createBrowserClient } from "@supabase/ssr";

/** عميل Supabase للمتصفح (مكونات العميل). يستخدم المفتاح العام فقط. */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
