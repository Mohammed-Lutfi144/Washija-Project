import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  // ترويسات الأمان (PLAN-ACCOUNTS 7). القاعدة الأخيرة تتغلب عند تطابق المفتاح نفسه.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      {
        // رابط الدعوة يحمل رمزًا سريًا: لا يُرسل في Referer، ولا يُفهرس ولا يُخزَّن
        source: "/i/:token*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "no-store" },
        ],
      },
      {
        // Service Worker: يُتحقق من نسخته في كل مرة حتى يصل التحديث فورًا
        source: "/sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }],
      },
      {
        // Digital Asset Links لتطبيق أندرويد (App Links): يجب أن يُقدَّم JSON صريحًا
        source: "/.well-known/assetlinks.json",
        headers: [{ key: "Content-Type", value: "application/json" }],
      },
    ];
  },
  // رابط فيديو العرض. مؤقت (307) حتى يمكن تغييره دون أن تحفظه المتصفحات.
  async redirects() {
    return [{ source: "/video", destination: "https://youtu.be/XYzccGWeoXY", permanent: false }];
  },
  images: {
    // الصور المصغّرة لفيديوهات يوتيوب في معاينة النشاط
    remotePatterns: [{ protocol: "https", hostname: "i.ytimg.com", pathname: "/vi/**" }],
  },
  partialPrefetching: true,
  turbopack: {
    // جذر المشروع صراحةً حتى لا يلتقط package-lock.json من المجلد الأب.
    root: path.join(__dirname),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
