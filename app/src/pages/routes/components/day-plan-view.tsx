import { Fragment, useEffect, useMemo, useState, type FC } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, Bookmark, BookmarkCheck, CloudRain, Coffee, Flag, ListPlus, MapPin, Navigation, NavigationOff, RefreshCw, Sparkles, Sunset, X } from "lucide-react";
import { MapOverlay, MapTop } from "@/components/layout/map-overlay";
import { Button } from "@/components/ui/button";
import { Overline } from "@/components/ui/overline";
import { Skeleton } from "@/components/ui/skeleton";
import { categoryStyle } from "@/config/categories";
import { getTimingIssuesLabel } from "@/config/constants/dropdowns/routes/visit-status.options";
import { getTravelModeLabel, getTravelModeVerb } from "@/config/constants/dropdowns/shared/travel-mode-form.options";
import { useAlternativeStop } from "@/features/day-plans/hooks/use-day-plans";
import type { PlanScheduledStop } from "@/features/day-plans/interfaces/day-plans.interfaces";
import { useCreateRoute, useRouteSchedule, useUpdateRoute } from "@/features/routes/hooks/use-routes";
import { RouteKinds, type ComputeRouteInput, type Waypoint } from "@/features/routes/interfaces/routes.interfaces";
import { usePreferences } from "@/features/users/hooks/use-users";
import { useWeather } from "@/features/weather/hooks/use-weather";
import { useOnline } from "@/hooks/use-online";
import type { DayPlanDraft } from "@/stores/active-route";
import { useMapStore, type MapMarker, type MapPolyline } from "@/stores/map";
import { decodePolyline } from "@/lib/geo";
import { navigationUrl } from "@/lib/directions";
import { formatDate, formatDistance, formatLocalTime, formatSeconds } from "@/lib/format";
import { openPlaceSheet } from "@/lib/open-place";
import { cn } from "@/lib/utils";
import { CURRENT_LOCATION_LABEL } from "@/config/constants/dropdowns/routes/route-kind.options";
import { toast } from "@/hooks/use-toast";
import type { PlaceSnapshot } from "@/features/lists/interfaces/lists.interfaces";
import { applyLiveOrder, cleanStop, effectiveDeparture, isIndoor, rainLikely, stopToSnapshot, weatherAt } from "../utils/route.utils";
import { useRunningLate } from "../hooks/use-running-late";
import { RunningLateNotice } from "./running-late-notice";
import { SaveStopsToListDialog } from "./save-stops-to-list-dialog";
import { useOnTheMove } from "../hooks/use-on-the-move";
import { DragHandle, SortableList } from "./sortable-list";
import { VisitDurationSelect } from "./visit-duration-select";
import { VisitStatusLine } from "./visit-status";
import { RainWarning, WeatherMini } from "./weather-mini";
import { SaveRouteDialog } from "./save-route-dialog";
import { NextStopChip } from "./route-bar";
import { MODE_ICON } from "../utils/mode-icons";

const LAYER = "day-plan";

interface DayPlanViewProps {
    draft: DayPlanDraft;
    onChange: (draft: DayPlanDraft) => void;
    onRegenerate: (() => void) | null;
    onNewPlan: () => void;
}

/**
 * Timed day plan (§3.9): start, travel legs, stops and breaks as rows, weather per stop, opening-hours
 * status; remove / drag to reorder / "Suggest another" / duration changes re-run the timing check.
 */
export const DayPlanView: FC<DayPlanViewProps> = ({ draft, onChange, onRegenerate, onNewPlan }) => {
    const prefs = usePreferences();
    const { units, language: lang } = prefs;
    const online = useOnline();
    const [, setSearchParams] = useSearchParams();
    const [saveOpen, setSaveOpen] = useState(false);
    const [following, setFollowing] = useState(false);
    const [listOpen, setListOpen] = useState(false);
    const createRoute = useCreateRoute();
    const updateRoute = useUpdateRoute();
    const alternative = useAlternativeStop();
    const setLayer = useMapStore((s) => s.setLayer);
    const clearLayer = useMapStore((s) => s.clearLayer);

    const stops = draft.stops;
    const last = stops[stops.length - 1];
    // "Anywhere": end at the last stop. Plain coordinates (no place ids) keep the final leg at 0 s.
    const destination: Waypoint = draft.end ?? (last ? { label: last.label, lat: last.lat, lng: last.lng } : draft.start);
    const departure = effectiveDeparture(draft.departure_at);
    const input: ComputeRouteInput | null = stops.length
        ? { origin: draft.start, destination, stops: stops.map(cleanStop), mode: draft.mode, ...(departure ? { departure_at: departure } : {}), lang }
        : null;
    const useGenerated = !draft.edited && !!draft.generated;
    const scheduleQuery = useRouteSchedule(useGenerated ? null : input);
    const schedule = useGenerated ? draft.generated!.schedule : scheduleQuery.data;
    const checking = !useGenerated && scheduleQuery.isFetching;
    const polyline = useGenerated ? draft.generated!.encoded_polyline : (scheduleQuery.data?.encoded_polyline ?? null);
    const distance = useGenerated ? draft.generated!.distance_m : scheduleQuery.data?.distance_m;
    const path = useMemo(() => (polyline ? decodePolyline(polyline) : []), [polyline]);
    const weather = useWeather(draft.start);
    const byIndex = (schedule?.stops ?? []) as PlanScheduledStop[];
    const offset = schedule?.utc_offset_minutes;

    const targets = useMemo(() => stops.filter((s) => s.place_id).map((s) => ({ id: s.place_id!, name: s.label, lat: s.lat, lng: s.lng })), [stops]);
    const move = useOnTheMove({ enabled: following, path, targets, mode: draft.mode, proximityAlerts: prefs.proximity_alerts, units });
    const late = useRunningLate({ enabled: following && move.live && !checking, stops, passedIds: move.passedIds, destination, mode: draft.mode, lang, planned: schedule?.stops });
    const listPlaces = useMemo(() => stops.map(stopToSnapshot).filter((p): p is PlaceSnapshot => !!p), [stops]);

    // Map: numbered stops, start / end, the plan polyline.
    const travelledKey = move.travelled.length ? `${move.travelled.length}:${move.travelled[move.travelled.length - 1].lat.toFixed(5)}` : "";
    useEffect(() => {
        const markers: MapMarker[] = [{ id: "plan-start", lat: draft.start.lat, lng: draft.start.lng, category: "OTHER", label: draft.start.label, variant: "origin", text: "A", placeId: draft.start.place_id }];
        if (draft.end && (draft.end.lat !== draft.start.lat || draft.end.lng !== draft.start.lng))
            markers.push({ id: "plan-end", lat: draft.end.lat, lng: draft.end.lng, category: "OTHER", label: draft.end.label, variant: "destination", text: "B", placeId: draft.end.place_id });
        stops.forEach((s, i) =>
            markers.push({ id: s.place_id ?? `stop-${i}`, placeId: s.place_id, lat: s.lat, lng: s.lng, category: (s.category as MapMarker["category"]) ?? "OTHER", label: s.label, variant: "numbered", number: i + 1 }),
        );
        const polylines: MapPolyline[] = path.length ? [{ id: "plan", path, kind: "route" }] : [];
        if (move.travelled.length > 1) polylines.push({ id: "plan-travelled", path: move.travelled, kind: "travelled" });
        setLayer(LAYER, { markers, polylines });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [draft.start, draft.end, stops, path, travelledKey, setLayer]);
    useEffect(() => () => clearLayer(LAYER), [clearLayer]);
    useEffect(() => {
        const pts = path.length ? path : [draft.start, ...stops];
        useMapStore.getState().fitTo(pts);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [polyline]);

    // ── Edits (each re-runs the timing check) ──
    const edit = (patch: Partial<DayPlanDraft>) => onChange({ ...draft, ...patch, edited: true });
    const removeAt = (i: number) => edit({ stops: stops.filter((_, k) => k !== i) });
    const setMinutes = (i: number, m: number) => edit({ stops: stops.map((s, k) => (k === i ? { ...s, visit_minutes: m } : s)) });
    const suggestAnother = (i: number) => {
        const current = stops[i];
        alternative.mutate(
            { stops: stops.map(cleanStop), index: i, mode: draft.mode, exclude: draft.rejected.filter(Boolean).slice(-40), lang },
            {
                onSuccess: (res) => {
                    if (!res.stop) return;
                    const replacement = { ...res.stop, is_break: current.is_break };
                    edit({ stops: stops.map((s, k) => (k === i ? replacement : s)), rejected: current.place_id ? [...draft.rejected, current.place_id] : draft.rejected });
                },
            },
        );
    };

    const skipLate = (placeId: string) => {
        const i = stops.findIndex((s) => s.place_id === placeId);
        if (i < 0 || stops.length <= 1) return;
        toast({ title: `Skipped ${stops[i].label}`, duration: 2000 });
        removeAt(i);
    };
    const reorderLate = (order: string[]) => {
        edit({ stops: applyLiveOrder(stops, (s) => s.place_id, move.passedIds, order) });
        toast({ title: "Stops reordered", description: late.reorderLabel ?? undefined, duration: 2000 });
    };

    const saveInput = input
        ? {
              ...input,
              departure_at: departure,
              kind: RouteKinds.DAY_PLAN,
              ...(draft.plan_input ? { plan_input: draft.plan_input } : {}),
              ...(polyline && distance != null && schedule ? { encoded_polyline: polyline, distance_m: Math.round(distance), duration_s: Math.round(schedule.total_s) } : {}),
          }
        : null;
    const onSaveClick = () => {
        if (!saveInput) return;
        if (draft.savedId) updateRoute.mutate({ id: draft.savedId, input: { stops: saveInput.stops, mode: draft.mode, departure_at: departure ?? null } });
        else setSaveOpen(true);
    };
    const save = async (name: string) => {
        if (!saveInput) return;
        const route = await createRoute.mutateAsync({ ...saveInput, name });
        onChange({ ...draft, savedId: route.id, title: route.name });
    };

    const navHref = navigationUrl({ lat: destination.lat, lng: destination.lng, googlePlaceId: destination.google_place_id, name: destination.label }, draft.mode, {
        origin: draft.start.label === CURRENT_LOCATION_LABEL && !draft.start.place_id ? null : draft.start,
        waypoints: (draft.end ? stops : stops.slice(0, -1)).map((s) => ({ lat: s.lat, lng: s.lng })),
    });

    const verb = getTravelModeVerb(draft.mode);
    const ModeIcon = MODE_ICON[draft.mode];
    const gen = draft.generated;
    const legRow = (seconds: number | undefined, key: string) => (
        <div key={key} className="flex items-center gap-3 py-1 pl-[15px]">
            <span className="h-6 w-0 border-l-2 border-dotted border-muted-soft" aria-hidden />
            <span className="caption inline-flex items-center gap-1.5 text-muted-text tabular-nums">
                <ModeIcon className="size-3.5" aria-hidden />
                {checking || seconds == null ? <Skeleton className="h-3 w-16" /> : `${formatSeconds(Math.max(60, seconds))} ${verb}`}
            </span>
        </div>
    );

    return (
        <>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-8 md:px-6">
                <Overline className="mt-1 text-primary">
                    <Sparkles /> AI-generated plan
                </Overline>
                <h1 className="display-md mt-1">{draft.title}</h1>
                <div className="caption mt-1.5 text-muted-text tabular-nums">
                    {[
                        gen?.date ? formatDate(`${gen.date}T12:00:00Z`, { weekday: "short", day: "numeric", month: "short" }) : schedule ? formatDate(schedule.departure_at, { weekday: "short", day: "numeric", month: "short" }) : null,
                        schedule ? `${formatLocalTime(schedule.departure_at, offset)}–${schedule.end_local}` : null,
                        schedule ? formatSeconds(schedule.total_s) : null,
                        distance != null ? `${formatDistance(distance, units)} ${getTravelModeLabel(draft.mode).toLowerCase()}` : null,
                    ]
                        .filter(Boolean)
                        .join(" · ")}
                </div>
                {gen?.sun && (
                    <div className="caption mt-1 inline-flex items-center gap-1 text-muted-text">
                        <Sunset className="size-3.5" /> Sunset {gen.sun.sunset_local}
                    </div>
                )}

                {gen?.rain_expected && (
                    <div className="mt-3 flex items-start gap-2 rounded-[10px] bg-info/10 px-3 py-2 text-sm text-ink">
                        <CloudRain className="mt-0.5 size-4 flex-none text-info" /> Rain is expected — indoor places are planned for the rainy hours where possible.
                    </div>
                )}
                {!!gen?.notes.length && !draft.edited && (
                    <ul className="mt-3 space-y-1 text-sm text-muted-text">
                        {gen.notes.map((n) => (
                            <li key={n}>{n}</li>
                        ))}
                    </ul>
                )}

                {schedule && !checking && (
                    <div className={cn("mt-3 flex items-center gap-2 rounded-[10px] px-3 py-2 text-sm font-medium", schedule.issues ? "bg-warning/10 text-ink" : "bg-success/10 text-ink")} role="status">
                        {schedule.issues ? <AlertTriangle className="size-4 text-warning" /> : <Flag className="size-4 text-success" />}
                        {getTimingIssuesLabel(schedule.issues)}
                        {schedule.issues > 0 && <span className="font-normal text-muted-text">— remove or reorder the flagged stops</span>}
                    </div>
                )}
                {scheduleQuery.error && !useGenerated && (
                    <div className="mt-3 flex items-center gap-2 rounded-[10px] bg-error/10 px-3 py-2 text-sm text-ink">
                        <AlertTriangle className="size-4 flex-none text-error" />
                        <span className="flex-1">{scheduleQuery.error.message}</span>
                        <Button size="sm" variant="ghost" onClick={() => void scheduleQuery.refetch()}>
                            Retry
                        </Button>
                    </div>
                )}

                {following && !move.live && <p className="caption mt-3 text-muted-text">Turn on location to see your next stop and get notified when you're close.</p>}
                {following && late.notice && (
                    <RunningLateNotice
                        className="mt-3"
                        notice={late.notice}
                        canSkip={stops.length > 1}
                        onSkip={() => skipLate(late.notice!.placeId)}
                        onReorder={late.reorderIds ? () => reorderLate(late.reorderIds!) : null}
                        reorderLoading={late.reorderLoading}
                        onDismiss={() => late.dismiss(late.notice!.placeId)}
                    />
                )}
                {following && move.live && move.next && move.aheadM != null && (
                    <div className="mt-3 md:hidden">
                        <NextStopChip name={move.next.name} aheadM={move.aheadM} units={units} onOpen={() => openPlaceSheet(setSearchParams, move.next!.id)} />
                    </div>
                )}

                {/* Timeline */}
                <div className="mt-4" aria-label="Plan timeline">
                    <div className="flex items-center gap-3 py-1.5">
                        <span className="grid size-8 flex-none place-items-center rounded-full bg-user-location/15 text-user-location">
                            <MapPin className="size-4" />
                        </span>
                        <span className="w-12 flex-none text-[15px] font-semibold tabular-nums">{schedule ? formatLocalTime(schedule.departure_at, offset) : <Skeleton className="h-4 w-10" />}</span>
                        <span className="min-w-0 flex-1 truncate text-base text-ink">{draft.start.label}</span>
                    </div>
                    <SortableList
                        items={stops.map((s, i) => ({ s, key: `${s.place_id ?? s.label}-${i}` }))}
                        getId={(x) => x.key}
                        disabled={checking}
                        onReorder={(next) => edit({ stops: next.map((x) => x.s) })}
                        renderItem={({ s }, i, handle) => {
                            const sched = byIndex[i] && byIndex[i].place_id === s.place_id ? byIndex[i] : undefined;
                            const w = sched ? (weatherAt(weather.data, sched.arrival_at) ?? sched.weather ?? null) : null;
                            const style = categoryStyle(s.category);
                            const minutes = sched?.visit_minutes ?? s.visit_minutes ?? 30;
                            return (
                                <Fragment>
                                    {legRow(sched?.travel_from_previous_s, `leg-${i}`)}
                                    <div className={cn("flex items-start gap-3 rounded-xl py-2", s.is_break && "-mx-2 bg-surface-card px-2")}>
                                        <span className="z-[1] grid size-8 flex-none place-items-center rounded-full border-2 border-canvas text-[13px] font-bold text-white" style={{ background: style.color }}>
                                            {s.is_break ? <Coffee className="size-4" aria-label="Break" /> : i + 1}
                                        </span>
                                        <div className="w-12 flex-none pt-1 text-[15px] font-semibold tabular-nums">{checking || !sched ? <Skeleton className="h-4 w-10" /> : sched.arrival_local}</div>
                                        <div className="min-w-0 flex-1">
                                            <button
                                                type="button"
                                                className="text-left text-base font-semibold leading-snug text-ink hover:text-primary"
                                                onClick={() => s.place_id && openPlaceSheet(setSearchParams, s.place_id)}
                                            >
                                                {s.is_break && <span className="font-normal text-muted-text">Break · </span>}
                                                {s.label}
                                            </button>
                                            {s.why && <p className="mt-0.5 text-sm leading-snug text-body">{s.why}</p>}
                                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                                                {sched && !checking && <VisitStatusLine check={sched.check} message={sched.message} />}
                                                {w && <WeatherMini weather={w} units={units} />}
                                            </div>
                                            {w && rainLikely(w) && !isIndoor(s.category) && !s.is_break && <RainWarning className="mt-0.5" />}
                                            <div className="mt-1.5 flex flex-wrap items-center gap-1">
                                                <VisitDurationSelect value={minutes} name={s.label} onChange={(m) => setMinutes(i, m)} disabled={checking} />
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="h-8 gap-1 px-2.5 text-[13px]"
                                                    onClick={() => suggestAnother(i)}
                                                    loading={alternative.isPending && alternative.variables?.index === i}
                                                    disabled={!online || alternative.isPending}
                                                >
                                                    {!(alternative.isPending && alternative.variables?.index === i) && <RefreshCw className="size-3.5" />} Suggest another
                                                </Button>
                                            </div>
                                        </div>
                                        <div className="flex flex-none flex-col items-center">
                                            <DragHandle handle={handle} label={`Reorder ${s.label}`} />
                                            <button
                                                type="button"
                                                aria-label={`Remove ${s.label}`}
                                                disabled={stops.length <= 1}
                                                onClick={() => removeAt(i)}
                                                className="grid size-9 place-items-center rounded-full text-muted-text hover:bg-surface-card hover:text-ink disabled:opacity-40"
                                            >
                                                <X className="size-4" />
                                            </button>
                                        </div>
                                    </div>
                                </Fragment>
                            );
                        }}
                    />
                    {draft.end && (
                        <>
                            {legRow(schedule?.legs_s?.[stops.length], "leg-end")}
                            <div className="flex items-center gap-3 py-1.5">
                                <span className="grid size-8 flex-none place-items-center rounded-full bg-primary-soft text-primary">
                                    <Flag className="size-4" />
                                </span>
                                <span className="w-12 flex-none text-[15px] font-semibold tabular-nums">{schedule && !checking ? schedule.end_local : <Skeleton className="h-4 w-10" />}</span>
                                <span className="min-w-0 flex-1 truncate text-base text-ink">{draft.end.label}</span>
                            </div>
                        </>
                    )}
                </div>
                <p className="caption mt-3 text-muted-text">
                    Times are local to each place. Places by Google · Wikipedia.{" "}
                    {weather.data ? `Weather: ${weather.data.attribution.text}` : gen?.weather_attribution ? `Weather: ${gen.weather_attribution.text}` : ""}
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                    {onRegenerate && (
                        <Button variant="secondary" size="sm" onClick={onRegenerate} disabled={!online}>
                            <RefreshCw /> Regenerate
                        </Button>
                    )}
                    <Button variant="secondary" size="sm" onClick={() => setListOpen(true)} disabled={!listPlaces.length}>
                        <ListPlus /> Save stops to a list
                    </Button>
                    <Button variant="ghost" size="sm" onClick={onNewPlan}>
                        New plan
                    </Button>
                </div>
            </div>

            <div className="flex flex-none gap-2 border-t border-hairline px-4 py-3 md:px-6">
                <Button variant="secondary" onClick={onSaveClick} disabled={!saveInput || checking} loading={updateRoute.isPending}>
                    {draft.savedId ? <BookmarkCheck className="text-primary" /> : <Bookmark />} {draft.savedId ? "Save changes" : "Save plan"}
                </Button>
                {following ? (
                    <>
                        <Button asChild className="flex-1">
                            <a href={navHref} target="_blank" rel="noreferrer">
                                <Navigation /> Navigate
                            </a>
                        </Button>
                        <Button variant="secondary" size="icon" aria-label="Stop following the plan" onClick={() => setFollowing(false)}>
                            <NavigationOff />
                        </Button>
                    </>
                ) : (
                    <Button className="flex-1" onClick={() => setFollowing(true)} disabled={!stops.length}>
                        <Navigation /> Start
                    </Button>
                )}
            </div>

            {following && move.live && move.next && move.aheadM != null && (
                <MapOverlay>
                    <MapTop className="hidden md:flex">
                        <NextStopChip name={move.next.name} aheadM={move.aheadM} units={units} onOpen={() => openPlaceSheet(setSearchParams, move.next!.id)} />
                    </MapTop>
                </MapOverlay>
            )}

            <SaveStopsToListDialog open={listOpen} onOpenChange={setListOpen} places={listPlaces} defaultListName={draft.title} />
            <SaveRouteDialog
                open={saveOpen}
                onOpenChange={setSaveOpen}
                defaultName={draft.title}
                title="Save plan"
                description="Saved plans appear in Routes on all your devices and can be started like a route."
                pending={createRoute.isPending}
                onSave={save}
            />
        </>
    );
};
