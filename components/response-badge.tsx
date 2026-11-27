import { CircleCheck, CircleDashed, CircleMinus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { RESPONSE_STATUS } from "@/lib/constants";

type Status = keyof typeof RESPONSE_STATUS;
const icons = { done: CircleCheck, partial: CircleMinus, not_done: CircleDashed };

/** شارة استجابة ولي الأمر للنشاط المنزلي. */
export function ResponseBadge({ status }: { status: Status | null | undefined }) {
  if (!status) return <Badge tone="neutral">بانتظار استجابة الأهل</Badge>;
  const Icon = icons[status];
  return (
    <Badge tone={RESPONSE_STATUS[status].tone}>
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {RESPONSE_STATUS[status].label}
    </Badge>
  );
}
