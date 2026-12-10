import type { FC } from "react";
import { ArrowDownUp, Clock, SkipForward, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VisitStatuses } from "@/features/routes/interfaces/routes.interfaces";
import { formatSeconds } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { LateNotice } from "../hooks/use-running-late";

interface RunningLateNoticeProps {
    notice: LateNotice;
    canSkip: boolean;
    onSkip: () => void;
    /** Present only when the Fix proposes a reorder. */
    onReorder: (() => void) | null;
    reorderLoading: boolean;
    onDismiss: () => void;
    className?: string;
}

/** On the move (§3.8): running late and a later stop will close before arrival → "Skip" or "Reorder". */
export const RunningLateNotice: FC<RunningLateNoticeProps> = ({ notice, canSkip, onSkip, onReorder, reorderLoading, onDismiss, className }) => {
    const { live } = notice;
    const detail =
        live.check.status === VisitStatuses.CLOSED
            ? `It will be closed when you get there at ${live.arrival_local}.`
            : `You'd arrive at ${live.arrival_local}; it closes at ${live.check.closes_at}${live.check.minutes_available != null ? ` (${live.check.minutes_available} min left)` : ""}.`;
    return (
        <div role="alert" className={cn("rounded-[10px] border border-warning/30 bg-warning/10 px-3 py-2.5 text-sm text-ink", className)}>
            <div className="flex items-start gap-2">
                <Clock className="mt-0.5 size-4 flex-none text-warning" />
                <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                        Running {formatSeconds(notice.lateMinutes * 60)} late · {notice.name}
                    </p>
                    <p className="mt-0.5 text-body">{detail}</p>
                </div>
                <button type="button" aria-label="Dismiss" onClick={onDismiss} className="-m-1 grid size-8 flex-none place-items-center rounded-full text-muted-text hover:bg-surface-card hover:text-ink">
                    <X className="size-4" />
                </button>
            </div>
            <div className="mt-2 flex flex-wrap gap-2 pl-6">
                <Button size="sm" variant="secondary" onClick={onSkip} disabled={!canSkip}>
                    <SkipForward /> Skip
                </Button>
                {(onReorder || reorderLoading) && (
                    <Button size="sm" variant="secondary" onClick={() => onReorder?.()} loading={reorderLoading} disabled={!onReorder}>
                        {!reorderLoading && <ArrowDownUp />} Reorder
                    </Button>
                )}
            </div>
        </div>
    );
};
