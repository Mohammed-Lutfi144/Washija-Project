import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** رابط تأكيد البريد بعد التسجيل. */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const token_hash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  if (token_hash && type) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.verifyOtp({ type, token_hash });
    if (!error) {
      const role = data.user?.user_metadata?.role;
      return NextResponse.redirect(new URL(role === "teacher" ? "/teacher" : "/join", request.url));
    }
  }
  return NextResponse.redirect(new URL("/login?error=confirm", request.url));
}
