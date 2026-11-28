import type { MetadataRoute } from "next";

/** بيان التطبيق (PWA / TWA): يُخدم على /manifest.webmanifest. التطبيق يفتح على /start. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "وَشيجة",
    short_name: "وَشيجة",
    description: "تواصل تربوي بين المركز والبيت.",
    id: "/start",
    start_url: "/start",
    scope: "/",
    display: "standalone",
    dir: "rtl",
    lang: "ar",
    theme_color: "#C2386F",
    background_color: "#FFF9FB",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/brand/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
