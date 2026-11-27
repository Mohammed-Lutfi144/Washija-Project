import type { Metadata } from "next";
import { MessageCircleHeart } from "lucide-react";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "المساعد — وَشيجة" };

// يُبنى في المرحلة 5 (القسم 6.5). موجود الآن حتى لا يقود الشريط السفلي إلى صفحة مفقودة.
export default function AssistantPlaceholder() {
  return (
    <Card tone="lavender" className="text-center">
      <MessageCircleHeart className="mx-auto h-10 w-10 text-lavender-ink" aria-hidden />
      <h1 className="mt-3 text-xl font-bold">مساعد وَشيجة</h1>
      <p className="mt-2 text-muted">يجهّز المساعد قريبًا ليجيب عن أسئلتكم بالاعتماد على سجل طفلكم ومصادر موثوقة.</p>
    </Card>
  );
}
