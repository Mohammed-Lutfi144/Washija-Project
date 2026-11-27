import type { Metadata } from "next";
import { TrendingUp } from "lucide-react";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "التطور — وَشيجة" };

// يُبنى في المرحلة 6 (الأنماط المعتمدة والرسوم). موجود الآن حتى لا يقود الشريط السفلي إلى صفحة مفقودة.
export default function ProgressPlaceholder() {
  return (
    <Card tone="sky" className="text-center">
      <TrendingUp className="mx-auto h-10 w-10 text-sky-ink" aria-hidden />
      <h1 className="mt-3 text-xl font-bold">تطور طفلكم</h1>
      <p className="mt-2 text-muted">ستظهر هنا قريبًا الأنماط التي يعتمدها المعلم ورسم مبسّط لتطور طفلكم.</p>
    </Card>
  );
}
