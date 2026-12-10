import { useState, type FC } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, ChevronRight, MoreHorizontal, Route as RouteIcon, Sparkles, Trash2 } from "lucide-react";
import { Overline } from "@/components/ui/overline";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { useDeleteRoute, useSavedRoutes } from "@/features/routes/hooks/use-routes";
import { RouteKinds, type SavedRouteSummary } from "@/features/routes/interfaces/routes.interfaces";
import type { Unit } from "@/features/users/interfaces/users.interfaces";
import { getRouteKindLabel } from "@/config/constants/dropdowns/routes/route-kind.options";
import { getTravelModeLabel } from "@/config/constants/dropdowns/shared/travel-mode-form.options";
import { Routes } from "@/routes/routes";
import { useActiveRouteStore } from "@/stores/active-route";
import { formatDistance, formatSeconds } from "@/lib/format";
import { MODE_ICON } from "../utils/mode-icons";

export const SavedRowSkeletons: FC<{ count?: number }> = ({ count = 3 }) => (
    <div aria-hidden>
        {Array.from({ length: count }, (_, i) => (
            <div key={i} className="flex min-h-16 items-center gap-3 border-b border-hairline-soft py-2">
                <Skeleton className="size-9 rounded-full" />
                <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-1/2" />
                    <Skeleton className="h-3 w-3/4" />
                </div>
            </div>
        ))}
    </div>
);

const metaFor = (r: SavedRouteSummary, units: Unit) =>
    [
        r.kind === RouteKinds.DAY_PLAN ? getRouteKindLabel(r.kind) : getTravelModeLabel(r.travel_mode),
        r.stop_count ? `${r.stop_count} stop${r.stop_count === 1 ? "" : "s"}` : null,
        formatDistance(r.distance_m, units),
        formatSeconds(r.duration_s),
    ]
        .filter(Boolean)
        .join(" · ");

/** "Saved routes" overline + rows (mockup `.saved-row`), with delete behind a confirmation. */
export const SavedRoutesList: FC<{ units: Unit }> = ({ units }) => {
    const navigate = useNavigate();
    const { data, isLoading, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useSavedRoutes();
    const remove = useDeleteRoute();
    const [deleting, setDeleting] = useState<SavedRouteSummary | null>(null);
    const rows = data?.pages.flatMap((p) => p.data) ?? [];

    return (
        <section aria-labelledby="saved-routes-title" className="mt-6">
            <Overline id="saved-routes-title">Saved routes</Overline>
            {isLoading && <SavedRowSkeletons />}
            {error && (
                <div className="mt-2 flex items-center gap-2 text-sm text-muted-text">
                    <AlertTriangle className="size-4 text-error" /> <span className="flex-1">{error.message}</span>
                    <Button size="sm" variant="ghost" onClick={() => void refetch()}>
                        Retry
                    </Button>
                </div>
            )}
            {!isLoading && !error && !rows.length && <p className="mt-2 text-sm text-muted-text">Routes and day plans you save appear here, on all your devices.</p>}
            <div className="mt-1">
                {rows.map((r) => {
                    const Icon = r.kind === RouteKinds.DAY_PLAN ? Sparkles : (MODE_ICON[r.travel_mode] ?? RouteIcon);
                    return (
                        <div key={r.id} className="flex min-h-16 items-center gap-1 border-b border-hairline-soft hover:bg-surface-soft">
                            <button type="button" className="flex min-w-0 flex-1 items-center gap-3 py-2 text-left" onClick={() => navigate(Routes.routes.saved(r.id))}>
                                <span className="grid size-9 flex-none place-items-center rounded-full bg-primary-soft text-primary-pressed">
                                    <Icon className="size-[18px]" />
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-base font-semibold text-ink">{r.name}</span>
                                    <span className="block truncate caption text-muted-text tabular-nums">{metaFor(r, units)}</span>
                                </span>
                                <ChevronRight className="size-[18px] flex-none text-muted-text" />
                            </button>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="ghost" size="icon-sm" aria-label={`More actions for ${r.name}`}>
                                        <MoreHorizontal />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuItem onSelect={() => setDeleting(r)} className="text-error focus:text-error">
                                        <Trash2 /> Delete
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    );
                })}
            </div>
            {hasNextPage && (
                <Button variant="ghost" className="mt-2 w-full" loading={isFetchingNextPage} onClick={() => void fetchNextPage()}>
                    Show more
                </Button>
            )}
            <ConfirmationDialog
                isOpen={!!deleting}
                onClose={() => setDeleting(null)}
                title={deleting?.kind === RouteKinds.DAY_PLAN ? "Delete this day plan?" : "Delete this route?"}
                description={`“${deleting?.name ?? ""}” will be removed from all your devices.`}
                confirmText="Delete"
                variant="destructive"
                isLoading={remove.isPending}
                onConfirm={() =>
                    deleting &&
                    remove.mutate(deleting.id, {
                        onSuccess: () => {
                            const s = useActiveRouteStore.getState();
                            if (s.savedId === deleting.id) s.patchPlanner({ savedId: null, savedName: null });
                            if (s.dayPlan?.savedId === deleting.id) s.setDayPlan({ ...s.dayPlan, savedId: null });
                            setDeleting(null);
                        },
                    })
                }
            />
        </section>
    );
};
