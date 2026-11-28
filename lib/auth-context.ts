import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * تمرير نتيجة فحص الدور من proxy.ts إلى الصفحة دون إعادة الاستعلام (PLAN-ACCOUNTS المرحلة ز-ج).
 *
 * proxy.ts يقرأ الملف الشخصي من القاعدة في كل طلب (فالموقوف يُخرَج فورًا كما كان)، ثم يضع النتيجة في
 * ترويسة **طلب** داخلية (لا تصل إلى المتصفح) موقّعة HMAC-SHA256 بمفتاح مشتق من مفتاح الخدمة.
 * الصفحة تقبلها فقط إذا: التوقيع صحيح، ومعرّف المستخدم فيها = sub في JWT الذي تحققت منه getClaims،
 * ولم تنتهِ مهلتها القصيرة. غير ذلك (مسار خارج proxy مثل /i/*، أو ترويسة مزوّرة من العميل) ← استعلام القاعدة.
 * لا يُستورد "server-only" هنا لأن proxy.ts يستورده أيضًا.
 */
export const AUTH_CTX_HEADER = "x-wsh-auth-ctx";
const TTL_MS = 60_000;

export type Role = "super_admin" | "school_admin" | "teacher" | "parent";

export type ProfileRow = {
  id: string;
  role: Role;
  full_name: string;
  school_id: string | null;
  username: string | null;
  must_change_password: boolean;
  is_active: boolean;
  schools: { is_active: boolean } | null;
};

export const PROFILE_COLUMNS = "id, role, full_name, school_id, username, must_change_password, is_active, schools(is_active)";

/** الحساب نشط ومدرسته (إن وُجدت) نشطة — نفس منطق private.me_active() في القاعدة. */
export const rowIsActive = (row: ProfileRow) => row.is_active && (row.school_id === null || row.schools?.is_active === true);

function key(): Buffer | null {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return secret ? createHash("sha256").update(`washeeja:auth-ctx:v1:${secret}`).digest() : null;
}

const mac = (k: Buffer, payload: string) => createHmac("sha256", k).update(payload).digest("base64url");

export function signAuthContext(row: ProfileRow): string | null {
  const k = key();
  if (!k) return null;
  const payload = Buffer.from(JSON.stringify({ v: 1, sub: row.id, exp: Date.now() + TTL_MS, p: row }), "utf8").toString("base64url");
  return `${payload}.${mac(k, payload)}`;
}

export function verifyAuthContext(value: string | null | undefined, uid: string): ProfileRow | null {
  const k = key();
  if (!k || !value) return null;
  const [payload, sig] = value.split(".");
  if (!payload || !sig) return null;
  const expected = Buffer.from(mac(k, payload));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const ctx = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { v: number; sub: string; exp: number; p: ProfileRow };
    if (ctx.v !== 1 || ctx.sub !== uid || ctx.p?.id !== uid || ctx.exp < Date.now()) return null;
    return ctx.p;
  } catch {
    return null;
  }
}
