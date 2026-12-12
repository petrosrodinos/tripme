import type { FC } from "react";
import { CalendarClock, CheckCircle2, Radio } from "lucide-react";
import type { TripStatus } from "@/features/agencies/interfaces/agencies.interfaces";
import { getTripStatusLabel } from "@/config/constants/dropdowns/agencies/trip-status-filter.options";
import { cn } from "@/lib/utils";

const TONE: Record<TripStatus, { className: string; icon: typeof Radio }> = {
    ongoing: { className: "bg-success/12 text-success", icon: Radio },
    upcoming: { className: "bg-primary-soft text-primary-pressed", icon: CalendarClock },
    past: { className: "bg-surface-card text-muted-text", icon: CheckCircle2 },
};

/** Trip status chip: icon + label, never colour alone. */
export const TripStatusPill: FC<{ status: TripStatus }> = ({ status }) => {
    const { className, icon: Icon } = TONE[status];
    return (
        <span className={cn("inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-full px-2 text-xs font-semibold", className)}>
            <Icon className="size-3.5" />
            {getTripStatusLabel(status)}
        </span>
    );
};
