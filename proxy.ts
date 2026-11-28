import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { AUTH_CTX_HEADER, PROFILE_COLUMNS, rowIsActive, signAuthContext, type ProfileRow, type Role } from "@/lib/auth-context";
import { perfFetch, perfLog, serverTiming } from "@/lib/perf";

const AREA: Record<Role, string> = {
  super_admin: "/admin",
  school_admin: "/school",
  teacher: "/teacher",
  parent: "/parent",
};

/** منطقة المسار المحمية (أو null). /join منطقة ولي الأمر. */
function areaOf(pathname: string): Role | null {
  if (pathname.startsWith("/admin")) return "super_admin";
  if (pathname.startsWith("/school")) return "school_admin";
  if (pathname.startsWith("/teacher")) return "teacher";
  if (pathname.startsWith("/parent") || pathname.startsWith("/join")) return "parent";
  return null;
}

/**
 * في كل طلب لمسار محمي (PLAN-ACCOUNTS 3):
 *  - يحدّث جلسة Supabase،
 *  - يقرأ الملف الشخصي من القاعدة (الدور، الإيقاف، إيقاف المدرسة، تغيير كلمة المرور الإجباري)،
 *  - يوجّه كل دور إلى منطقته ويمنع الدخول بين المناطق.
 * الحماية الفعلية للبيانات تبقى عبر RLS؛ هذا خط الدفاع الأول للتنقل.
 * لا يعترض /i/* و /video و /.well-known/* و /parent-access و /manifest.webmanifest و /sw.js و /offline.html (خارج matcher).
 * /start داخل matcher لتحديث الجلسة فقط: ليس منطقة محمية، فيمرّ بلا تسجيل دخول.
 */
export async function proxy(request: NextRequest) {
  const t0 = performance.now();
  const at = Date.now();
  const timing: Record<string, number> = {};
  const res = await route(request, timing);
  timing.proxy = performance.now() - t0;
  // Server-Timing: مدد فقط (لا بيانات)
  res.headers.set("Server-Timing", serverTiming(timing));
  perfLog("proxy", `${request.method} ${request.nextUrl.pathname} ${serverTiming(timing)}`, at, timing.proxy);
  return res;
}

async function route(request: NextRequest, timing: Record<string, number>) {
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response; // Supabase غير مهيأ بعد (تطوير محلي)

  const supabase = createServerClient(url, key, {
    global: { fetch: perfFetch("proxy") },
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
  });

  // لا تضع أي منطق بين إنشاء العميل وهذا السطر (توصية Supabase لتحديث الجلسة بشكل صحيح)
  let t = performance.now();
  const { data } = await supabase.auth.getClaims();
  timing.auth = performance.now() - t;
  const uid = data?.claims?.sub;

  const { pathname } = request.nextUrl;
  const redirectTo = (path: string, params?: Record<string, string>) => {
    const target = request.nextUrl.clone();
    target.pathname = path;
    target.search = "";
    for (const [k, v] of Object.entries(params ?? {})) target.searchParams.set(k, v);
    const res = NextResponse.redirect(target);
    response.cookies.getAll().forEach((c) => res.cookies.set(c));
    return res;
  };

  /** متابعة الطلب: ترويسة السياق الموقّعة (أو حذف أي ترويسة بالاسم نفسه أرسلها العميل) + ملفات الجلسة المحدّثة */
  const pass = (row?: ProfileRow) => {
    const headers = new Headers(request.headers);
    const ctx = row ? signAuthContext(row) : null;
    if (ctx) headers.set(AUTH_CTX_HEADER, ctx);
    else headers.delete(AUTH_CTX_HEADER);
    const res = NextResponse.next({ request: { headers } });
    response.cookies.getAll().forEach((c) => res.cookies.set(c));
    return res;
  };

  const area = areaOf(pathname);
  const isLogin = pathname === "/login";
  const isChange = pathname === "/change-password";

  if (!uid) {
    // ولي الأمر لا يدخل بكلمة مرور: صفحة لطيفة تطلب رابطًا جديدًا من المعلم
    if (area === "parent") return redirectTo("/parent-access");
    if (area) return redirectTo("/login", { next: pathname });
    if (isChange) return redirectTo("/login");
    return pass();
  }

  t = performance.now();
  const { data: p } = await supabase
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .eq("id", uid)
    .maybeSingle<ProfileRow>();

  timing.role = performance.now() - t;
  const active = !!p && rowIsActive(p);
  if (!p || !active) {
    // حساب موقوف أو بلا ملف (تسجيل عام): إنهاء الجلسة فورًا
    await supabase.auth.signOut();
    if (isLogin) return pass();
    return redirectTo("/login", { error: "inactive" });
  }

  const home = AREA[p.role];
  if (p.must_change_password && p.role !== "parent") {
    return isChange ? pass(p) : redirectTo("/change-password");
  }
  // /start (بداية التطبيق): صاحب الجلسة إلى منطقته مباشرة (307 قبل أي عرض)
  if (isChange || isLogin || pathname === "/start") return redirectTo(home);
  if (area && area !== p.role) return redirectTo(home);
  return pass(p);
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/school/:path*",
    "/teacher/:path*",
    "/parent/:path*",
    "/join",
    "/login",
    "/start",
    "/change-password",
  ],
};
