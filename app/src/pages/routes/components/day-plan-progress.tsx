import type { FC } from "react";
import { Check, Circle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DayPlanProgressOptions } from "@/config/constants/dropdowns/routes/day-plan-progress.options";
import type { PlanProgress } from "@/features/day-plans/interfaces/day-plans.interfaces";
import { cn } from "@/lib/utils";

/** Step-by-step progress for the AI day planner (never a bare spinner) with Cancel (§5.4). */
export const DayPlanProgressView: FC<{ steps: PlanProgress[]; onCancel: () => void }> = ({ steps, onCancel }) => {
    const received = new Set(steps.map((s) => s.step));
    const current = steps[steps.length - 1]?.step;
    const visible = DayPlanProgressOptions.filter((o) => !o.optional || received.has(o.id));
    const currentIndex = visible.findIndex((o) => o.id === current);
    return (
        <div className="flex flex-col items-center px-2 py-8 text-center">
            <h2 className="display-md">Planning your day</h2>
            <p className="mt-1 text-body text-muted-text">This usually takes 10–30 seconds.</p>
            <ol className="mt-6 w-full max-w-[320px] space-y-3 text-left" aria-live="polite">
                {visible.map((o, i) => {
                    const done = currentIndex > i;
                    const active = currentIndex === i || (currentIndex < 0 && i === 0);
                    const message = steps.find((s) => s.step === o.id)?.message ?? o.label;
                    return (
                        <li key={o.id} className={cn("flex items-center gap-3 text-base", done ? "text-muted-text" : active ? "font-medium text-ink" : "text-muted-soft")}>
                            {done ? (
                                <Check className="size-5 flex-none text-success" aria-hidden />
                            ) : active ? (
                                <Loader2 className="size-5 flex-none animate-spin text-primary" aria-hidden />
                            ) : (
                                <Circle className="size-5 flex-none" aria-hidden />
                            )}
                            <span>{message}</span>
                            {done && <span className="sr-only">done</span>}
                        </li>
                    );
                })}
            </ol>
            <Button variant="secondary" className="mt-8" onClick={onCancel}>
                Cancel
            </Button>
        </div>
    );
};
