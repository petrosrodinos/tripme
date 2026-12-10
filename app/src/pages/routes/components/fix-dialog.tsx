import type { FC } from "react";
import { AlertTriangle, ArrowRight, Wand2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useScheduleFix } from "@/features/routes/hooks/use-routes";
import { ScheduleFixTypes, type ComputeRouteInput, type ScheduleBrief, type ScheduleFixProposal } from "@/features/routes/interfaces/routes.interfaces";
import { getScheduleFixTypeDescription, getScheduleFixTypeLabel } from "@/config/constants/dropdowns/routes/schedule-fix.options";
import { getTimingIssuesLabel } from "@/config/constants/dropdowns/routes/visit-status.options";
import { formatLocalTime, formatSeconds } from "@/lib/format";
import { cn } from "@/lib/utils";

interface FixDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    input: ComputeRouteInput | null;
    onApply: (proposal: ScheduleFixProposal) => void;
}

const Brief: FC<{ title: string; brief: ScheduleBrief; highlight?: boolean }> = ({ title, brief, highlight }) => (
    <div className={cn("flex-1 rounded-xl border border-hairline p-3", highlight && "border-primary bg-primary-soft")}>
        <div className="overline">{title}</div>
        <div className={cn("mt-1 text-[15px] font-semibold", brief.issues ? "text-warning" : "text-success")}>{getTimingIssuesLabel(brief.issues)}</div>
        <div className="caption text-muted-text tabular-nums">
            {formatSeconds(brief.total_s)} · ends {brief.end_local}
        </div>
    </div>
);

/** Suggested fix with before / after; the user chooses Apply or Keep mine (§3.8). */
export const FixDialog: FC<FixDialogProps> = ({ open, onOpenChange, input, onApply }) => {
    const { data, isLoading, error, refetch } = useScheduleFix(input, open);
    const proposal = data;
    const actionable = !!proposal && proposal.type !== ScheduleFixTypes.NONE && !!proposal.after;
    const offset = proposal?.after?.schedule.utc_offset_minutes;

    return (
        <Dialog open={open} onOpenChange={onOpenChange} closeOnOutsideClick>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Fix timing issues</DialogTitle>
                    <DialogDescription>{proposal && actionable ? getScheduleFixTypeDescription(proposal.type) : "We check other stop orders, departure times and skipping a stop."}</DialogDescription>
                </DialogHeader>

                {isLoading && (
                    <div className="space-y-3" aria-hidden>
                        <Skeleton className="h-5 w-2/3" />
                        <div className="flex gap-2">
                            <Skeleton className="h-20 flex-1 rounded-xl" />
                            <Skeleton className="h-20 flex-1 rounded-xl" />
                        </div>
                    </div>
                )}

                {error && (
                    <div className="flex items-start gap-2 rounded-md bg-error/10 px-3 py-2.5 text-sm text-ink">
                        <AlertTriangle className="mt-0.5 size-4 flex-none text-error" />
                        <span className="flex-1">{error.message}</span>
                        <Button size="sm" variant="ghost" onClick={() => void refetch()}>
                            Retry
                        </Button>
                    </div>
                )}

                {proposal && !actionable && (
                    <p className="text-body text-muted-text">{proposal.reason ?? getScheduleFixTypeDescription(ScheduleFixTypes.NONE)}</p>
                )}

                {proposal && actionable && proposal.before && proposal.after && (
                    <div className="space-y-3">
                        <div className="flex items-center gap-2 title-sm">
                            <Wand2 className="size-4 text-primary" /> {proposal.label ?? getScheduleFixTypeLabel(proposal.type)}
                        </div>
                        <div className="flex items-stretch gap-2">
                            <Brief title="Yours" brief={proposal.before} />
                            <ArrowRight className="size-4 self-center text-muted-text" aria-hidden />
                            <Brief title="Suggested" brief={proposal.after} highlight />
                        </div>
                        {proposal.type === ScheduleFixTypes.REORDER && proposal.stops && (
                            <ol className="list-decimal space-y-0.5 pl-5 text-sm text-body">
                                {proposal.stops.map((s, i) => (
                                    <li key={`${s.place_id ?? s.label}-${i}`}>{s.label}</li>
                                ))}
                            </ol>
                        )}
                        {proposal.type === ScheduleFixTypes.DEPART && proposal.departure_at && (
                            <p className="text-sm text-body tabular-nums">Leave at {formatLocalTime(proposal.departure_at, offset)} (local time)</p>
                        )}
                        {proposal.type === ScheduleFixTypes.REMOVE && proposal.removed?.length ? (
                            <p className="text-sm text-body">Skip: {proposal.removed.map((r) => r.label).join(", ")}</p>
                        ) : null}
                    </div>
                )}

                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>
                        {actionable ? "Keep mine" : "Close"}
                    </Button>
                    {actionable && (
                        <Button
                            onClick={() => {
                                onApply(proposal);
                                onOpenChange(false);
                            }}
                        >
                            Apply
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
