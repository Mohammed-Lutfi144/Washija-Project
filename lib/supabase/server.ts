import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * عميل Supabase للخادم (Server Components و Server Actions و Route Handlers).
 * يعمل بصلاحيات المستخدم الحالي فتُطبَّق عليه سياسات RLS.
 * أنشئ عميلًا جديدًا لكل طلب، ولا تشاركه بين الطلبات.
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // استُدعي من Server Component حيث لا يمكن كتابة الكوكيز؛
            // الـ middleware يتولى تحديث الجلسة في هذه الحالة.
          }
        },
      },
    },
  );
}
