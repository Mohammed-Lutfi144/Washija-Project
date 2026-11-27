import { CalendarHeart, GraduationCap } from "lucide-react";
import { demoSignIn } from "@/app/actions/auth";
import { SubmitButton } from "@/components/submit-button";
import { cn } from "@/lib/utils";

/** زرّا الدخول التجريبي السريع بحسابات العرض. */
export function DemoButtons({ className, stacked = false }: { className?: string; stacked?: boolean }) {
  return (
    <form action={demoSignIn} className={cn("flex flex-col gap-3", !stacked && "sm:flex-row", className)}>
      <SubmitButton name="role" value="teacher" size="lg" pendingText="جارٍ الدخول…">
        <GraduationCap className="h-5 w-5" aria-hidden />
        ادخل كمعلم
      </SubmitButton>
      <SubmitButton name="role" value="parent" variant="secondary" size="lg" pendingText="جارٍ الدخول…">
        <CalendarHeart className="h-5 w-5" aria-hidden />
        ادخل كولي أمر
      </SubmitButton>
    </form>
  );
}
