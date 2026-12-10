import { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useSavedRoute } from "@/features/routes/hooks/use-routes";
import { RouteKinds, type SavedRoute } from "@/features/routes/interfaces/routes.interfaces";
import type { PlaceSnapshot } from "@/features/lists/interfaces/lists.interfaces";
import { Routes } from "@/routes/routes";
import { PLANNER_DEFAULTS, RouteViews, getActiveRouteStoreState } from "@/stores/active-route";
import { getLocationStoreState, LocationPermissions } from "@/stores/location";
import { effectiveDeparture, stopToSnapshot, waypointToEndpoint } from "../utils/route.utils";

/** Opens a saved route or day plan with its saved parameters and fresh data (§3.7, §3.9). */
const openSaved = (route: SavedRoute) => {
    const store = getActiveRouteStoreState();
    const departure = effectiveDeparture(route.departure_at) ?? null;
    if (route.kind === RouteKinds.DAY_PLAN) {
        const input = (route.plan_input ?? null) as Record<string, unknown> | null;
        const anywhere = input?.end_mode === "anywhere";
        store.setDayPlan({
            savedId: route.id,
            title: route.name,
            mode: route.travel_mode,
            start: route.origin,
            end: anywhere ? null : route.destination,
            departure_at: departure ?? route.departure_at ?? new Date().toISOString(),
            stops: route.stops,
            rejected: [],
            generated: null,
            edited: true,
            plan_input: input,
        });
        return Routes.routes.day_plan;
    }
    const loc = getLocationStoreState();
    const live = loc.permission === LocationPermissions.GRANTED && loc.position ? { lat: loc.position.lat, lng: loc.position.lng } : loc.virtual ? { lat: loc.virtual.lat, lng: loc.virtual.lng } : null;
    const origin = waypointToEndpoint(route.origin);
    const destination = waypointToEndpoint(route.destination);
    const savedCurrent = origin.type === "current" ? route.origin : destination.type === "current" ? route.destination : null;
    const visitMinutes: Record<string, number> = {};
    route.stops.forEach((s) => s.place_id && s.visit_minutes && (visitMinutes[s.place_id] = s.visit_minutes));
    store.reset();
    store.patchPlanner({
        ...PLANNER_DEFAULTS,
        view: RouteViews.RESULT,
        origin,
        destination,
        mode: route.travel_mode,
        departureAt: departure,
        corridor: route.corridor_m,
        categories: route.categories.length ? route.categories : null,
        visitMinutes,
        anchor: live ?? (savedCurrent ? { lat: savedCurrent.lat, lng: savedCurrent.lng } : null),
        savedId: route.id,
        savedName: route.name,
    });
    store.setStops(route.stops.map(stopToSnapshot).filter((s): s is PlaceSnapshot => !!s));
    store.setActive(true);
    return Routes.routes.root;
};

export default function SavedRoutePage() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { data, error, refetch } = useSavedRoute(id ?? null);

    useEffect(() => {
        if (data) navigate(openSaved(data), { replace: true });
    }, [data, navigate]);

    if (error) {
        return (
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-2 md:px-6 md:pt-5">
                <Button variant="ghost" className="-ml-2 gap-1.5 px-2" onClick={() => navigate(Routes.routes.root)}>
                    <ArrowLeft className="size-[18px]" /> Routes
                </Button>
                <EmptyState
                    icon={AlertTriangle}
                    title="Couldn't open this route"
                    description={error.message}
                    action={
                        <Button variant="secondary" onClick={() => void refetch()}>
                            Try again
                        </Button>
                    }
                />
            </div>
        );
    }

    return (
        <div className="space-y-3 px-4 pt-3 md:px-6 md:pt-6" aria-busy>
            <Skeleton className="h-7 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-11 w-full rounded-[10px]" />
            <Skeleton className="h-11 w-full rounded-[10px]" />
            <Skeleton className="h-24 w-full rounded-xl" />
        </div>
    );
}
