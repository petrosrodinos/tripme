import type { FC } from "react";
import { AlertTriangle, Check, Clock, MapPinned, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { SourceBadge } from "@/components/places/category-chip";
import { categoryStyle } from "@/config/categories";
import { getPlaceCategoryLabel } from "@/config/constants/dropdowns/places/place-category-form.options";
import { CLOSED_WHEN_PASSING_LABEL } from "@/config/constants/dropdowns/routes/visit-status.options";
import type { RoutePoi } from "@/features/routes/interfaces/routes.interfaces";
import type { Unit } from "@/features/users/interfaces/users.interfaces";
import { useMapStore } from "@/stores/map";
import { formatDistance } from "@/lib/format";
import { cn } from "@/lib/utils";
import { formatAlong } from "../utils/route.utils";

export const TimelineSkeleton: FC<{ count?: number }> = ({ count = 4 }) => (
    <div aria-hidden>
        {Array.from({ length: count }, (_, i) => (
            <div key={i} className="flex gap-3 py-2.5">
                <Skeleton className="size-8 rounded-full" />
                <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-3 w-1/3" />
                    <Skeleton className="h-4 w-2/3" />
                    <Skeleton className="h-3 w-1/2" />
                </div>
            </div>
        ))}
    </div>
);

interface RouteTimelineProps {
    pois: RoutePoi[];
    stopIds: Set<string>;
    canAddStop: boolean;
    units: Unit;
    onOpen: (placeId: string) => void;
    onToggleStop: (poi: RoutePoi, isStop: boolean) => void;
}

/** POIs ordered along the route with numbered nodes and detour estimates (mockup timeline). */
export const RouteTimeline: FC<RouteTimelineProps> = ({ pois, stopIds, canAddStop, units, onOpen, onToggleStop }) => {
    const hoveredId = useMapStore((s) => s.hoveredId);
    const setHovered = useMapStore((s) => s.setHovered);

    if (!pois.length) return <EmptyState icon={MapPinned} title="No places in this corridor" description="Widen the corridor or add categories." className="pt-4" />;

    return (
        <ol aria-label="Places along the route">
            {pois.map((p, i) => {
                const style = categoryStyle(p.category);
                const isStop = stopIds.has(p.id);
                const hovered = hoveredId === p.id;
                return (
                    <li
                        key={p.id}
                        className={cn(
                            "group relative flex items-start gap-3 py-2.5",
                            "before:absolute before:bottom-0 before:left-[15px] before:top-0 before:w-0.5 before:bg-hairline",
                            "first:before:top-6 last:before:bottom-[calc(100%-24px)] only:before:hidden",
                        )}
                        onMouseEnter={() => setHovered(p.id)}
                        onMouseLeave={() => setHovered(null)}
                    >
                        <span className="z-[1] grid size-8 flex-none place-items-center rounded-full border-2 border-canvas text-[13px] font-bold text-white" style={{ background: style.color }}>
                            {i + 1}
                        </span>
                        <button
                            type="button"
                            className="min-w-0 flex-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            onClick={() => onOpen(p.id)}
                        >
                            <div className="caption text-muted-text tabular-nums">
                                {formatAlong(p.along_m, units)} · {getPlaceCategoryLabel(p.category)}
                            </div>
                            <div className={cn("text-base font-semibold leading-snug text-ink transition-colors group-hover:text-primary", hovered && "text-primary")}>
                                {p.name}
                                {p.wikipedia_only && <SourceBadge />}
                            </div>
                            <div className="caption text-muted-text tabular-nums">
                                {formatDistance(p.offset_m, units)} off route · ~{p.detour_minutes} min detour
                            </div>
                            {p.closed_when_passing && (
                                <div className="mt-0.5 inline-flex items-center gap-1 caption text-warning">
                                    <Clock className="size-3.5" aria-hidden /> {CLOSED_WHEN_PASSING_LABEL}
                                </div>
                            )}
                        </button>
                        <Button
                            size="sm"
                            variant={isStop ? "soft" : "secondary"}
                            className={cn("flex-none gap-1", !isStop && "text-primary")}
                            aria-pressed={isStop}
                            aria-label={isStop ? `Remove ${p.name} from stops` : `Add ${p.name} as a stop`}
                            disabled={!isStop && !canAddStop}
                            onClick={() => onToggleStop(p, isStop)}
                        >
                            {isStop ? <Check /> : <Plus />} Stop
                        </Button>
                    </li>
                );
            })}
        </ol>
    );
};

export const PoisError: FC<{ message: string; onRetry: () => void }> = ({ message, onRetry }) => (
    <EmptyState
        icon={AlertTriangle}
        title="Couldn't load places along the route"
        description={message}
        action={
            <Button variant="secondary" onClick={onRetry}>
                Try again
            </Button>
        }
    />
);
