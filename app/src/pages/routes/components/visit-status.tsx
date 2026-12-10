import type { FC } from "react";
import { AlertTriangle, CheckCircle2, Clock, XCircle, type LucideIcon } from "lucide-react";
import { VisitStatuses, type VisitCheck, type VisitStatus } from "@/features/routes/interfaces/routes.interfaces";
import { getVisitStatusLabel } from "@/config/constants/dropdowns/routes/visit-status.options";
import { cn } from "@/lib/utils";

const TONE: Record<VisitStatus, { icon: LucideIcon; className: string }> = {
    OPEN: { icon: CheckCircle2, className: "text-success" },
    CLOSES_DURING: { icon: AlertTriangle, className: "text-warning" },
    NOT_OPEN_YET: { icon: AlertTriangle, className: "text-warning" },
    CLOSED: { icon: XCircle, className: "text-error" },
    UNKNOWN: { icon: Clock, className: "text-muted-text" },
};

/** Opening-hours status for a stop: semantic colour + icon + text (§3.8, §5.4). Times are the place's local time. */
export const VisitStatusLine: FC<{ check: VisitCheck; message?: string | null; className?: string }> = ({ check, message, className }) => {
    const tone = TONE[check.status] ?? TONE.UNKNOWN;
    const Icon = tone.icon;
    const label = getVisitStatusLabel(check.status);
    const detail = check.status === VisitStatuses.UNKNOWN ? label : (message ?? label);
    return (
        <span className={cn("inline-flex items-start gap-1 text-[13px] font-medium leading-[1.45] tabular-nums", tone.className, className)}>
            <Icon className="mt-[2px] size-3.5 flex-none" aria-hidden />
            <span>
                {detail !== label && <span className="sr-only">{label}: </span>}
                {detail}
            </span>
        </span>
    );
};
