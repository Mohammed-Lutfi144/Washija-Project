import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Arabic } from "next/font/google";
import { Suspense } from "react";
import { LangSync } from "@/components/lang";
import { ServiceWorkerRegister } from "@/components/pwa";
import { LANG_SCRIPT } from "@/lib/i18n";
import "./globals.css";

const plexArabic = IBM_Plex_Sans_Arabic({
  variable: "--font-plex-arabic",
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "وَشيجة — تواصل تربوي بين المركز والبيت",
  description:
    "منصة تواصل تربوي ذكية تربط معلم التربية الخاصة بولي أمر الطالب لتكتمل حلقة المتابعة اليومية.",
};

export const viewport: Viewport = {
  themeColor: "#ffc6da",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning className={`${plexArabic.variable} h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: LANG_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        {children}
        <Suspense><LangSync /></Suspense>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
