import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

/**
 * يحدّث جلسة Supabase في كل طلب، ويوجّه المستخدم حسب الدور (فحص تفاؤلي سريع).
 * الفحص الموثوق للدور يتم في تخطيطات /teacher و /parent من جدول profiles، والحماية الفعلية للبيانات عبر RLS.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response; // Supabase غير مهيأ بعد (تطوير محلي)

  const supabase = createServerClient(
    url,
    key,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  // لا تضع أي منطق بين إنشاء العميل وهذا السطر (توصية Supabase لتحديث الجلسة بشكل صحيح)
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const role = (claims?.user_metadata as { role?: string } | undefined)?.role;

  const { pathname } = request.nextUrl;
  const redirectTo = (path: string) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.search = "";
    if (path === "/login") url.searchParams.set("next", pathname);
    const res = NextResponse.redirect(url);
    // انقل كوكيز الجلسة المحدّثة إلى الاستجابة الجديدة
    response.cookies.getAll().forEach((c) => res.cookies.set(c));
    return res;
  };

  const isTeacherArea = pathname.startsWith("/teacher");
  const isParentArea = pathname.startsWith("/parent") || pathname.startsWith("/join");

  if (!claims && (isTeacherArea || isParentArea)) return redirectTo("/login");

  if (claims) {
    if (isTeacherArea && role === "parent") return redirectTo("/parent");
    if (isParentArea && role === "teacher") return redirectTo("/teacher");
    if (pathname === "/login" || pathname === "/signup") {
      return redirectTo(role === "teacher" ? "/teacher" : "/parent");
    }
  }

  return response;
}

export const config = {
  matcher: ["/teacher/:path*", "/parent/:path*", "/join", "/login", "/signup"],
};
