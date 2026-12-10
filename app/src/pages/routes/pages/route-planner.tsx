import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, Bookmark, BookmarkCheck, LocateOff, Navigation, Route as RouteIcon, Sparkles, WifiOff, X } from "lucide-react";
import { MapOverlay, MapTop } from "@/components/layout/map-overlay";
import { useSheetSnap } from "@/components/layout/sheet-context";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Overline } from "@/components/ui/overline";
import { Skeleton } from "@/components/ui/skeleton";
import { CategoryFilterChip } from "@/components/places/category-chip";
import { usePlaceDetails } from "@/features/places/hooks/use-places";
import { SIGHT_CATEGORIES, type PlaceCategory } from "@/features/places/interfaces/places.interfaces";
import { usePreferences } from "@/features/users/hooks/use-users";
import { useWeather } from "@/features/weather/hooks/use-weather";
import { useComputeRoute, useCreateRoute, useRoutePois, useRouteSchedule, useUpdateRoute } from "@/features/routes/hooks/use-routes";
import { CORRIDOR_DEFAULTS, CORRIDOR_STEPS, ROUTE_LIMITS, RouteKinds, ScheduleFixTypes, type ComputeRouteInput, type ScheduleFixProposal } from "@/features/routes/interfaces/routes.interfaces";
import type { PlaceSnapshot } from "@/features/lists/interfaces/lists.interfaces";
import { getRouteAlternativeLabel } from "@/config/constants/dropdowns/routes/route-kind.options";
import { getTravelModeLabel } from "@/config/constants/dropdowns/shared/travel-mode-form.options";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useOnline } from "@/hooks/use-online";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { toast } from "@/hooks/use-toast";
import { Routes } from "@/routes/routes";
import { MAX_ROUTE_STOPS, RouteViews, getActiveRouteStoreState, useActiveRouteStore, type RouteEndpoint } from "@/stores/active-route";
import { useActiveLocation } from "@/stores/location";
import { useMapStore, type MapMarker, type MapPolyline } from "@/stores/map";
import { decodePolyline } from "@/lib/geo";
import { navigationUrl } from "@/lib/directions";
import { formatDistance, formatSeconds } from "@/lib/format";
import { openPlaceSheet } from "@/lib/open-place";
import { cn } from "@/lib/utils";
import { PlannerFields } from "../components/planner-fields";
import { ModeSegmented } from "../components/mode-segmented";
import { SavedRoutesList } from "../components/saved-routes-list";
import { PoisError, RouteTimeline, TimelineSkeleton } from "../components/route-timeline";
import { StopsSchedule } from "../components/stops-schedule";
import { FixDialog } from "../components/fix-dialog";
import { SaveRouteDialog } from "../components/save-route-dialog";
import { NextStopChip, RouteBar } from "../components/route-bar";
import { useOnTheMove, type MoveTarget } from "../hooks/use-on-the-move";
import { useRunningLate } from "../hooks/use-running-late";
import { RunningLateNotice } from "../components/running-late-notice";
import { applyLiveOrder, effectiveDeparture, endpointLabel, endpointToWaypoint, snapshotToStop } from "../utils/route.utils";

const LAYER = "routes";
/** Query param set by the place sheet's "Route to here" (internal place id). */
const ROUTE_TO_PARAM = "to";

const corridorIndex = (m: number) => CORRIDOR_STEPS.reduce((best, v, i) => (Math.abs(v - m) < Math.abs(CORRIDOR_STEPS[best] - m) ? i : best), 0);

/** Routes: planner (origin / destination / stops / mode), result with POIs along the route, schedule and saved routes (§3.7–3.8). */
export default function RoutePlannerPage() {
    usePageMetadata({ title: "Routes" });
    useSheetSnap("half");
    const prefs = usePreferences();
    const { units, language: lang } = prefs;
    const navigate = useNavigate();
    const online = useOnline();
    const [searchParams, setSearchParams] = useSearchParams();
    const location = useActiveLocation();
    const s = useActiveRouteStore();
    const setLayer = useMapStore((m) => m.setLayer);
    const clearLayer = useMapStore((m) => m.clearLayer);
    const [fixOpen, setFixOpen] = useState(false);
    const [saveOpen, setSaveOpen] = useState(false);
    const createRoute = useCreateRoute();
    const updateRoute = useUpdateRoute();

    const mode = s.mode ?? prefs.default_travel_mode;
    const corridor = s.corridor ?? CORRIDOR_DEFAULTS[mode];
    const debouncedCorridor = useDebouncedValue(corridor, 450);
    const categories = s.categories ?? SIGHT_CATEGORIES;
    const resultView = s.view === RouteViews.RESULT;

    // "Route to here" from the place sheet: destination = that place, origin = my location.
    const toId = searchParams.get(ROUTE_TO_PARAM);
    const toPlace = usePlaceDetails(toId, lang, null);
    useEffect(() => {
        if (!toId || (!toPlace.data && !toPlace.error)) return;
        const next = new URLSearchParams(searchParams);
        next.delete(ROUTE_TO_PARAM);
        setSearchParams(next, { replace: true });
        if (!toPlace.data) return;
        const p = toPlace.data;
        const st = getActiveRouteStoreState();
        st.reset();
        st.patchPlanner({
            destination: { type: "place", label: p.name, lat: p.lat, lng: p.lng, place_id: p.id, google_place_id: p.google_place_id ?? undefined, category: p.category },
            ...(location ? { anchor: { lat: location.lat, lng: location.lng }, view: RouteViews.RESULT } : {}),
        });
        st.setActive(!!location);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [toId, toPlace.data, toPlace.error]);

    // The place sheet's "Add as stop" works while a route is shown.
    useEffect(() => {
        useActiveRouteStore.getState().setActive(resultView);
    }, [resultView]);

    const originWp = endpointToWaypoint(s.origin, s.anchor);
    const destWp = endpointToWaypoint(s.destination, s.anchor);
    const departure = effectiveDeparture(s.departureAt);

    const computeInput: ComputeRouteInput | null =
        resultView && originWp && destWp ? { origin: originWp, destination: destWp, stops: s.stops.map((x) => snapshotToStop(x)), mode, ...(departure ? { departure_at: departure } : {}), lang } : null;
    const scheduleInput: ComputeRouteInput | null = computeInput && s.stops.length ? { ...computeInput, stops: s.stops.map((x) => snapshotToStop(x, s.visitMinutes[x.place_id])) } : null;

    const compute = useComputeRoute(computeInput);
    const routes = compute.data?.data ?? [];
    const altIndex = Math.min(s.altIndex, Math.max(0, routes.length - 1));
    const selected = routes[altIndex];
    const polyline = selected?.encoded_polyline ?? null;
    const path = useMemo(() => (polyline ? decodePolyline(polyline) : []), [polyline]);

    const pois = useRoutePois(
        selected
            ? { polyline: selected.encoded_polyline, mode, corridor_m: debouncedCorridor, categories, duration_s: selected.duration_s, ...(departure ? { departure_at: departure } : {}), lang }
            : null,
    );
    const poiItems = useMemo(() => pois.data?.data ?? [], [pois.data]);
    const schedule = useRouteSchedule(scheduleInput);
    const weather = useWeather(originWp);

    const stopIds = useMemo(() => new Set(s.stops.map((x) => x.place_id)), [s.stops]);

    // On the move: next POI / stop and proximity notices.
    const targets = useMemo<MoveTarget[]>(
        () => [
            ...s.stops.map((x) => ({ id: x.place_id, name: x.name, lat: x.lat, lng: x.lng })),
            ...poiItems.filter((p) => !stopIds.has(p.id)).map((p) => ({ id: p.id, name: p.name, lat: p.lat, lng: p.lng, along_m: p.along_m })),
        ],
        [s.stops, poiItems, stopIds],
    );
    const move = useOnTheMove({ enabled: resultView && !!selected, path, targets, mode, proximityAlerts: prefs.proximity_alerts, units });
    const late = useRunningLate({
        enabled: move.live && !!scheduleInput && !schedule.isFetching,
        stops: scheduleInput?.stops ?? [],
        passedIds: move.passedIds,
        destination: destWp,
        mode,
        lang,
        planned: schedule.data?.stops,
    });
    const skipLate = (placeId: string) => {
        const stop = s.stops.find((x) => x.place_id === placeId);
        if (!stop) return;
        s.removeStop(placeId);
        toast({ title: `Skipped ${stop.name}`, duration: 2000 });
    };
    const reorderLate = (order: string[]) => {
        s.setStops(applyLiveOrder(s.stops, (x) => x.place_id, move.passedIds, order));
        toast({ title: "Stops reordered", description: late.reorderLabel ?? undefined, duration: 2000 });
    };

    // ── Map ──
    const travelledKey = move.travelled.length ? `${move.travelled.length}:${move.travelled[move.travelled.length - 1].lat.toFixed(5)}` : "";
    useEffect(() => {
        const markers: MapMarker[] = [];
        const polylines: MapPolyline[] = [];
        const oPoint = originWp ?? (s.origin.type === "current" && location ? { lat: location.lat, lng: location.lng } : null);
        if (oPoint && (resultView || s.origin.type === "place"))
            markers.push({ id: "route-origin", lat: oPoint.lat, lng: oPoint.lng, category: "OTHER", label: endpointLabel(s.origin), variant: "origin", text: "A", placeId: originWp?.place_id });
        if (destWp) markers.push({ id: "route-destination", lat: destWp.lat, lng: destWp.lng, category: "OTHER", label: destWp.label, variant: "destination", text: "B", placeId: destWp.place_id });
        s.stops.forEach((x) => markers.push({ id: `stop-${x.place_id}`, placeId: x.place_id, lat: x.lat, lng: x.lng, category: x.category, label: x.name, variant: "default" }));
        if (resultView) {
            poiItems.forEach((p, i) => {
                if (!stopIds.has(p.id)) markers.push({ id: p.id, placeId: p.id, lat: p.lat, lng: p.lng, category: p.category, label: p.name, variant: "numbered", number: i + 1 });
            });
            routes.forEach((r, i) => {
                if (i !== altIndex) polylines.push({ id: `alt-${i}`, path: decodePolyline(r.encoded_polyline), kind: "alternative", onClick: () => useActiveRouteStore.getState().patchPlanner({ altIndex: i }) });
            });
            if (path.length) {
                polylines.push({ id: "corridor", path, kind: "corridor", corridorMeters: corridor });
                polylines.push({ id: "route", path, kind: "route" });
                if (move.travelled.length > 1) polylines.push({ id: "travelled", path: move.travelled, kind: "travelled" });
            }
        }
        setLayer(LAYER, { markers, polylines });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [resultView, poiItems, routes, altIndex, path, corridor, s.stops, s.origin, s.destination, s.anchor, stopIds, travelledKey, setLayer]);
    useEffect(
        () => () => {
            clearLayer(LAYER);
            useMapStore.getState().setHovered(null);
        },
        [clearLayer],
    );
    useEffect(() => {
        if (resultView && path.length) useMapStore.getState().fitTo(path);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [polyline, resultView]);

    // ── Actions ──
    const needsLocation = (s.origin.type === "current" || s.destination?.type === "current") && !location;

    const showRoute = () => {
        if (!s.destination) return;
        if (needsLocation) {
            toast({ title: "Your location is off", description: "Turn on location or choose a starting point.", variant: "error" });
            return;
        }
        s.patchPlanner({ view: RouteViews.RESULT, altIndex: 0, anchor: location ? { lat: location.lat, lng: location.lng } : s.anchor });
        s.setActive(true);
    };
    const editRoute = () => s.patchPlanner({ view: RouteViews.PLAN });
    const closeRoute = () => s.reset();
    const swap = () => {
        if (!s.destination) return;
        s.patchPlanner({ origin: s.destination, destination: s.origin, altIndex: 0 });
        s.setStops([...s.stops].reverse());
    };
    const addStop = (stop: PlaceSnapshot) => {
        if (s.stops.length >= MAX_ROUTE_STOPS) {
            toast({ title: `Up to ${MAX_ROUTE_STOPS} stops`, description: "Remove a stop to add another.", variant: "error" });
            return;
        }
        s.addStop(stop);
        s.patchPlanner({ altIndex: 0 });
    };
    const setOrigin = (o: RouteEndpoint) => s.patchPlanner({ origin: o, altIndex: 0, ...(o.type === "current" && location ? { anchor: { lat: location.lat, lng: location.lng } } : {}) });
    const setDestination = (d: RouteEndpoint | null) => s.patchPlanner({ destination: d, altIndex: 0, ...(d?.type === "current" && location ? { anchor: { lat: location.lat, lng: location.lng } } : {}) });
    const openPlace = (placeId: string) => openPlaceSheet(setSearchParams, placeId);
    const toggleCategory = (c: PlaceCategory) => {
        const next = categories.includes(c) ? categories.filter((x) => x !== c) : [...categories, c];
        if (next.length) s.patchPlanner({ categories: next });
    };
    const applyFix = (p: ScheduleFixProposal) => {
        if (!p.stops) return;
        const byId = new Map(s.stops.map((x) => [x.place_id, x]));
        const next = p.stops.map((x) => (x.place_id ? byId.get(x.place_id) : undefined)).filter((x): x is PlaceSnapshot => !!x);
        const minutes = { ...s.visitMinutes };
        p.stops.forEach((x) => x.place_id && x.visit_minutes && (minutes[x.place_id] = x.visit_minutes));
        s.setStops(next);
        s.patchPlanner({ visitMinutes: minutes, ...(p.type === ScheduleFixTypes.DEPART && p.departure_at ? { departureAt: p.departure_at } : {}) });
        toast({ title: "Schedule updated", description: p.label, duration: 2000 });
    };

    const saveInputBase = computeInput && scheduleInput ? scheduleInput : computeInput;
    const onSaveClick = () => {
        if (!saveInputBase) return;
        if (s.savedId) {
            updateRoute.mutate({
                id: s.savedId,
                input: { origin: saveInputBase.origin, destination: saveInputBase.destination, stops: saveInputBase.stops ?? [], mode, departure_at: departure ?? null, corridor_m: corridor, categories },
            });
        } else setSaveOpen(true);
    };
    const save = async (name: string) => {
        if (!saveInputBase || !selected) return;
        const route = await createRoute.mutateAsync({
            ...saveInputBase,
            name,
            kind: RouteKinds.ROUTE,
            corridor_m: corridor,
            categories,
            encoded_polyline: selected.encoded_polyline,
            distance_m: selected.distance_m,
            duration_s: selected.duration_s,
        });
        s.patchPlanner({ savedId: route.id, savedName: route.name });
    };

    const navHref = destWp
        ? navigationUrl({ lat: destWp.lat, lng: destWp.lng, googlePlaceId: destWp.google_place_id, name: destWp.label }, mode, {
              origin: s.origin.type === "current" ? null : originWp,
              waypoints: s.stops.map((x) => ({ lat: x.lat, lng: x.lng })),
          })
        : undefined;

    const title = s.savedName ?? `${endpointLabel(s.origin)} → ${endpointLabel(s.destination)}`;
    const stopsText = s.stops.length ? `${s.stops.length} stop${s.stops.length === 1 ? "" : "s"}` : "";
    const fields = (
        <PlannerFields
            origin={s.origin}
            destination={s.destination}
            stops={s.stops}
            maxStops={MAX_ROUTE_STOPS}
            lang={lang}
            near={location}
            onOrigin={setOrigin}
            onDestination={setDestination}
            onAddStop={addStop}
            onRemoveStop={(id) => s.removeStop(id)}
            onReorderStops={(next) => s.setStops(next)}
            onSwap={swap}
        />
    );

    // ── Plan view ──
    if (!resultView) {
        return (
            <>
                <div className="flex-none px-4 pb-2 pt-0.5 md:px-6 md:pt-5">
                    <div className="flex min-h-11 items-center justify-between gap-3">
                        <h1 className="title-md md:display-md">Plan a route</h1>
                        <div className="flex items-center gap-1">
                            {(s.destination || s.stops.length > 0 || s.origin.type === "place") && (
                                <Button variant="ghost" size="sm" onClick={closeRoute}>
                                    Clear
                                </Button>
                            )}
                            <Button variant="soft" size="sm" className="gap-1.5" onClick={() => navigate(Routes.routes.day_plan)}>
                                <Sparkles className="size-3.5 text-primary" /> Plan my day
                            </Button>
                        </div>
                    </div>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-8 md:px-6">
                    <ModeSegmented value={mode} onChange={(m) => s.patchPlanner({ mode: m, corridor: null })} className="mt-2" />
                    <div className="mt-4">{fields}</div>
                    {needsLocation && (
                        <p className="mt-3 flex items-start gap-2 text-sm text-muted-text">
                            <LocateOff className="mt-0.5 size-4 flex-none" /> Location is off — choose a starting point, or turn on location to start from where you are.
                        </p>
                    )}
                    <Button className="mt-4 w-full" onClick={showRoute} disabled={!s.destination || needsLocation || !online}>
                        <RouteIcon /> Show route
                    </Button>
                    {!online && <p className="caption mt-2 text-muted-text">Routes need a connection.</p>}
                    <SavedRoutesList units={units} />
                </div>
            </>
        );
    }

    // ── Result view ──
    const summary = selected ? (
        <div className="min-w-0">
            <div className="title-md tabular-nums">
                {formatSeconds(selected.duration_s)} <span className="font-medium text-muted-text">· {formatDistance(selected.distance_m, units)}</span>
            </div>
            <div className="caption truncate text-muted-text">
                {[getRouteAlternativeLabel(altIndex), selected.description ? `via ${selected.description}` : null, stopsText || null, getTravelModeLabel(mode)].filter(Boolean).join(" · ")}
            </div>
        </div>
    ) : compute.isLoading ? (
        <div className="space-y-1.5" aria-hidden>
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-3 w-56" />
        </div>
    ) : null;

    const startButton = (cls?: string) => (
        <Button asChild className={cls} aria-disabled={!navHref}>
            <a href={navHref} target="_blank" rel="noreferrer">
                <Navigation /> {cls?.includes("flex-1") ? "Start navigation" : "Start"}
            </a>
        </Button>
    );

    const corridorIdx = corridorIndex(corridor);

    return (
        <>
            {/* Phone header: summary + Start */}
            <div className="flex flex-none items-center justify-between gap-3 px-4 pb-3 pt-0.5 md:hidden">
                {summary}
                {selected && startButton("h-10 flex-none px-3.5")}
            </div>
            {/* Panel header */}
            <div className="hidden flex-none items-center justify-between px-6 pb-1 pt-5 md:flex">
                <Button variant="ghost" onClick={editRoute} className="-ml-2 gap-1.5 px-2">
                    <ArrowLeft className="size-[18px]" /> Edit route
                </Button>
                <Button variant="ghost" size="icon-sm" aria-label="Close route" onClick={closeRoute}>
                    <X />
                </Button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-8 md:px-6">
                <div className="hidden md:block">
                    <h1 className="display-md mt-1 line-clamp-2">{title}</h1>
                    <ModeSegmented value={mode} onChange={(m) => s.patchPlanner({ mode: m, corridor: null, altIndex: 0 })} className="mt-3" />
                    <div className="mt-3">{fields}</div>
                    <div className="mt-4">{summary}</div>
                </div>

                {late.notice && (
                    <RunningLateNotice
                        className="mt-3"
                        notice={late.notice}
                        canSkip
                        onSkip={() => skipLate(late.notice!.placeId)}
                        onReorder={late.reorderIds ? () => reorderLate(late.reorderIds!) : null}
                        reorderLoading={late.reorderLoading}
                        onDismiss={() => late.dismiss(late.notice!.placeId)}
                    />
                )}
                {move.live && move.next && move.aheadM != null && (
                    <div className="mt-3 md:hidden">
                        <NextStopChip name={move.next.name} aheadM={move.aheadM} units={units} onOpen={() => openPlace(move.next!.id)} />
                    </div>
                )}

                {!computeInput && (
                    <EmptyState
                        icon={LocateOff}
                        title="Where are you starting from?"
                        description="Turn on location or choose a starting point."
                        action={<Button onClick={editRoute}>Edit route</Button>}
                    />
                )}
                {!online && !compute.data && <EmptyState icon={WifiOff} title="You're offline" description="Routes need a connection. Reconnect and try again." />}
                {compute.error && !compute.data && (
                    <EmptyState
                        icon={AlertTriangle}
                        title="No route found"
                        description={compute.error.message}
                        action={
                            <div className="flex gap-2">
                                <Button variant="secondary" onClick={editRoute}>
                                    Edit route
                                </Button>
                                <Button onClick={() => void compute.refetch()}>Try again</Button>
                            </div>
                        }
                    />
                )}
                {compute.isLoading && (
                    <div className="mt-3 flex gap-2" aria-hidden>
                        <Skeleton className="h-16 flex-1 rounded-xl" />
                        <Skeleton className="h-16 flex-1 rounded-xl" />
                    </div>
                )}

                {routes.length > 1 && (
                    <div className="mt-3 flex gap-2" role="radiogroup" aria-label="Route options">
                        {routes.map((r, i) => (
                            <button
                                key={i}
                                type="button"
                                role="radio"
                                aria-checked={i === altIndex}
                                onClick={() => s.patchPlanner({ altIndex: i })}
                                className={cn("min-w-0 flex-1 rounded-xl border border-hairline px-3 py-2.5 text-left transition-colors", i === altIndex ? "border-primary bg-primary-soft" : "hover:bg-surface-soft")}
                            >
                                <div className="text-[15px] font-semibold text-ink tabular-nums">{formatSeconds(r.duration_s)}</div>
                                <div className="caption truncate text-muted-text tabular-nums">
                                    {formatDistance(r.distance_m, units)} · {r.description ?? getRouteAlternativeLabel(i)}
                                </div>
                            </button>
                        ))}
                    </div>
                )}

                {selected && s.stops.length > 0 && (
                    <StopsSchedule
                        stops={s.stops}
                        schedule={schedule.data}
                        loading={schedule.isFetching}
                        error={schedule.error}
                        onRetry={() => void schedule.refetch()}
                        visitMinutes={s.visitMinutes}
                        onVisitMinutes={(id, m) => s.patchPlanner({ visitMinutes: { ...s.visitMinutes, [id]: m } })}
                        departureAt={s.departureAt}
                        onDeparture={(iso) => s.patchPlanner({ departureAt: iso })}
                        onFix={() => setFixOpen(true)}
                        forecast={weather.data}
                        units={units}
                        destinationLabel={endpointLabel(s.destination)}
                        onOpen={openPlace}
                    />
                )}

                {selected && (
                    <>
                        <div className="mt-5 flex items-center justify-between">
                            <label htmlFor="route-corridor" className="text-sm font-medium text-ink">
                                Corridor
                            </label>
                            <span className="text-sm font-semibold text-primary tabular-nums">{formatDistance(corridor, units)}</span>
                        </div>
                        <input
                            id="route-corridor"
                            type="range"
                            min={0}
                            max={CORRIDOR_STEPS.length - 1}
                            step={1}
                            value={corridorIdx}
                            aria-valuetext={formatDistance(corridor, units)}
                            onChange={(e) => s.patchPlanner({ corridor: CORRIDOR_STEPS[Number(e.target.value)] })}
                            className="mt-2 h-11 w-full cursor-pointer accent-primary"
                        />
                        <div className="-mx-4 mt-1 flex gap-2 overflow-x-auto px-4 no-scrollbar md:-mx-6 md:px-6">
                            {[...SIGHT_CATEGORIES, "FOOD" as const].map((c) => (
                                <CategoryFilterChip key={c} category={c} selected={categories.includes(c)} onToggle={() => toggleCategory(c)} />
                            ))}
                        </div>

                        <Overline className="mt-5" aria-live="polite">
                            {pois.isLoading || (pois.isFetching && !pois.data) ? "Finding places along the route…" : `${poiItems.length} place${poiItems.length === 1 ? "" : "s"} along the route`}
                        </Overline>
                        <div className="mt-1">
                            {pois.isLoading || (pois.isFetching && !pois.data) ? (
                                <TimelineSkeleton />
                            ) : pois.error && !pois.data ? (
                                <PoisError message={pois.error.message} onRetry={() => void pois.refetch()} />
                            ) : (
                                <div className={cn(pois.isFetching && "opacity-60 transition-opacity")}>
                                    <RouteTimeline
                                        pois={poiItems}
                                        stopIds={stopIds}
                                        canAddStop={s.stops.length < ROUTE_LIMITS.maxStops}
                                        units={units}
                                        onOpen={openPlace}
                                        onToggleStop={(p, isStop) =>
                                            isStop
                                                ? s.removeStop(p.id)
                                                : addStop({ place_id: p.id, name: p.name, category: p.category, lat: p.lat, lng: p.lng, thumbnail_url: p.thumbnail_url })
                                        }
                                    />
                                </div>
                            )}
                        </div>
                        {!!pois.data?.meta.degraded.length && <p className="caption mt-2 text-warning">Some sources didn't respond — results may be incomplete.</p>}
                        <p className="caption mt-4 text-muted-text">Routes and places by Google · Wikipedia</p>
                    </>
                )}
            </div>

            {/* Panel footer */}
            <div className="hidden flex-none gap-2 border-t border-hairline px-6 py-3 md:flex">
                <Button variant="secondary" onClick={onSaveClick} disabled={!selected} loading={updateRoute.isPending}>
                    {s.savedId ? <BookmarkCheck className="text-primary" /> : <Bookmark />} {s.savedId ? "Save changes" : "Save"}
                </Button>
                {startButton("flex-1")}
            </div>

            <MapOverlay>
                <MapTop>
                    <div className="md:hidden">
                        <RouteBar mode={mode} title={title} subtitle={[stopsText, getTravelModeLabel(mode)].filter(Boolean).join(" · ")} saved={!!s.savedId} onEdit={editRoute} onSave={onSaveClick} />
                    </div>
                    {move.live && move.next && move.aheadM != null && (
                        <div className="hidden md:block">
                            <NextStopChip name={move.next.name} aheadM={move.aheadM} units={units} onOpen={() => openPlace(move.next!.id)} />
                        </div>
                    )}
                </MapTop>
            </MapOverlay>

            <FixDialog open={fixOpen} onOpenChange={setFixOpen} input={scheduleInput} onApply={applyFix} />
            <SaveRouteDialog
                open={saveOpen}
                onOpenChange={setSaveOpen}
                defaultName={title}
                title="Save route"
                description="Saved routes are on all your devices and reopen with fresh places."
                pending={createRoute.isPending}
                onSave={save}
            />
        </>
    );
}
