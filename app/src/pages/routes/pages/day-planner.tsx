import { useEffect, useMemo, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, SearchX, WifiOff } from "lucide-react";
import { useSheetSnap } from "@/components/layout/sheet-context";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useGenerateDayPlan } from "@/features/day-plans/hooks/use-day-plans";
import { DayPlanPhases, type DayPlan, type DayPlanInput } from "@/features/day-plans/interfaces/day-plans.interfaces";
import { SIGHT_CATEGORIES, type PlaceCategory } from "@/features/places/interfaces/places.interfaces";
import type { Waypoint } from "@/features/routes/interfaces/routes.interfaces";
import { useLists } from "@/features/lists/hooks/use-lists";
import { usePreferences } from "@/features/users/hooks/use-users";
import { CURRENT_LOCATION_LABEL } from "@/config/constants/dropdowns/routes/route-kind.options";
import { useOnline } from "@/hooks/use-online";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { toast } from "@/hooks/use-toast";
import { Routes } from "@/routes/routes";
import { useActiveRouteStore, type DayPlanDraft, type RouteEndpoint } from "@/stores/active-route";
import { useActiveLocation } from "@/stores/location";
import { DayPlanForm } from "../components/day-plan-form";
import { DayPlanProgressView } from "../components/day-plan-progress";
import { DayPlanView } from "../components/day-plan-view";
import type { DayPlanFormValues } from "../validation-schemas/routes.schema";
import { PlanLengthModes } from "@/config/constants/dropdowns/routes/day-plan-duration-form.options";
import { endpointToWaypoint, planSpanMinutes, toLocalDateValue, toLocalTimeValue } from "../utils/route.utils";

/** Query param for "Plan my day from this list" (list id or "default"). */
const LIST_PARAM = "list";

const draftFromPlan = (plan: DayPlan): DayPlanDraft => ({
    savedId: null,
    title: plan.title,
    mode: plan.mode,
    start: plan.start,
    end: plan.end_mode === "anywhere" ? null : plan.end,
    departure_at: plan.schedule.departure_at,
    stops: plan.schedule.stops.map((s) => ({
        label: s.label,
        lat: s.lat,
        lng: s.lng,
        place_id: s.place_id,
        google_place_id: s.google_place_id,
        category: s.category,
        visit_minutes: s.visit_minutes,
        why: s.why,
        is_break: s.is_break,
        thumbnail_url: s.thumbnail_url ?? null,
    })),
    rejected: [],
    generated: plan,
    edited: false,
    plan_input: plan.plan_input as unknown as Record<string, unknown>,
});

const toEndpoint = (w: Waypoint | undefined | null): RouteEndpoint | null =>
    !w ? null : w.label === CURRENT_LOCATION_LABEL && !w.place_id ? { type: "current" } : { type: "place", label: w.label, lat: w.lat, lng: w.lng, place_id: w.place_id, google_place_id: w.google_place_id };

/** AI day planner: form → streamed progress → editable timed plan (§3.9). */
export default function DayPlannerPage() {
    usePageMetadata({ title: "Plan my day" });
    useSheetSnap("full");
    const navigate = useNavigate();
    const prefs = usePreferences();
    const online = useOnline();
    const location = useActiveLocation();
    const [searchParams] = useSearchParams();
    const listId = searchParams.get(LIST_PARAM);
    const lists = useLists();
    const listName = listId ? (lists.data?.find((l) => l.id === listId || (listId === "default" && l.is_default))?.name ?? null) : null;
    const dayPlan = useActiveRouteStore((s) => s.dayPlan);
    const setDayPlan = useActiveRouteStore((s) => s.setDayPlan);
    const gen = useGenerateDayPlan();
    const lastInput = useRef<DayPlanInput | null>((dayPlan?.plan_input as unknown as DayPlanInput) ?? null);

    // A route open in the planner shouldn't offer "Add as stop" while planning a day.
    useEffect(() => {
        useActiveRouteStore.getState().setActive(false);
    }, []);

    useEffect(() => {
        if (gen.phase === DayPlanPhases.DONE && gen.plan) {
            setDayPlan(draftFromPlan(gen.plan));
            gen.reset();
        }
    }, [gen, setDayPlan]);

    const defaults = useMemo<DayPlanFormValues>(() => {
        const prev = lastInput.current;
        const now = new Date();
        const start = new Date(now.getTime() + 30 * 60_000);
        start.setMinutes(start.getMinutes() < 30 ? 30 : 60, 0, 0);
        const sights = prefs.default_categories.filter((c) => SIGHT_CATEGORIES.includes(c));
        return {
            start: prev ? toEndpoint(prev.start) : location ? { type: "current" } : null,
            end_mode: prev?.end_mode ?? "same",
            end: toEndpoint(prev?.end),
            date: prev?.date && prev.date >= toLocalDateValue(now) ? prev.date : toLocalDateValue(start),
            start_time: prev?.start_time ?? toLocalTimeValue(start),
            length_mode: prev?.end_time ? PlanLengthModes.END_TIME : PlanLengthModes.DURATION,
            duration_hours: prev?.duration_hours ?? 4,
            end_time: prev?.end_time ?? "",
            mode: prev?.mode ?? prefs.default_travel_mode,
            categories: (prev?.categories as PlaceCategory[] | undefined) ?? (sights.length ? sights : SIGHT_CATEGORIES),
            interests: prev?.interests ?? "",
            pace: prev?.pace ?? "NORMAL",
            coffee_break: prev?.coffee_break ?? false,
            lunch_break: prev?.lunch_break ?? true,
            free_only: prev?.free_only ?? false,
            wheelchair_only: prev?.wheelchair_only ?? false,
            prefer_indoor_if_rain: prev?.prefer_indoor_if_rain ?? true,
        };
        // Defaults are read once per form mount.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [gen.phase === DayPlanPhases.IDLE, dayPlan === null]);

    const run = (input: DayPlanInput) => {
        lastInput.current = input;
        gen.start(input);
    };

    const submit = (v: DayPlanFormValues) => {
        const anchor = location ? { lat: location.lat, lng: location.lng } : null;
        const start = endpointToWaypoint(v.start as RouteEndpoint, anchor);
        const end = v.end_mode === "place" ? endpointToWaypoint(v.end as RouteEndpoint, anchor) : null;
        if (!start || (v.end_mode === "place" && !end)) {
            toast({ title: "Your location is off", description: "Choose a place to start from, or turn on location.", variant: "error" });
            return;
        }
        const startAt = new Date(`${v.date}T${v.start_time}`);
        const byEndTime = v.length_mode === PlanLengthModes.END_TIME;
        const minutes = byEndTime ? planSpanMinutes(v.start_time, v.end_time) : v.duration_hours * 60;
        if (startAt.getTime() + minutes * 60_000 < Date.now()) {
            toast({ title: "That time is already over", description: "Pick a later start time.", variant: "error" });
            return;
        }
        run({
            start,
            end_mode: v.end_mode,
            ...(end ? { end } : {}),
            date: v.date,
            start_time: v.start_time,
            ...(byEndTime ? { end_time: v.end_time } : { duration_hours: v.duration_hours }),
            mode: v.mode,
            categories: v.categories as PlaceCategory[],
            ...(v.interests.trim() ? { interests: v.interests.trim() } : {}),
            pace: v.pace,
            coffee_break: v.coffee_break,
            lunch_break: v.lunch_break,
            free_only: v.free_only,
            wheelchair_only: v.wheelchair_only,
            prefer_indoor_if_rain: v.prefer_indoor_if_rain,
            ...(listId ? { list_id: listId } : {}),
            lang: prefs.language,
        });
    };

    const regenerate = () => {
        const input = (dayPlan?.plan_input as unknown as DayPlanInput) ?? lastInput.current;
        if (!input) return;
        setDayPlan(null);
        run({ ...input, lang: prefs.language });
    };
    const newPlan = () => {
        if (dayPlan?.plan_input) lastInput.current = dayPlan.plan_input as unknown as DayPlanInput;
        setDayPlan(null);
        gen.reset();
    };

    const header = (
        <div className="flex flex-none items-center gap-2 px-4 pb-2 pt-0.5 md:px-6 md:pt-5">
            <Button variant="ghost" className="-ml-2 gap-1.5 px-2" onClick={() => navigate(Routes.routes.root)}>
                <ArrowLeft className="size-[18px]" /> Routes
            </Button>
        </div>
    );

    if (gen.phase === DayPlanPhases.RUNNING) {
        return (
            <>
                {header}
                <div className="min-h-0 flex-1 overflow-y-auto px-4 md:px-6">
                    <DayPlanProgressView steps={gen.steps} onCancel={gen.cancel} />
                </div>
            </>
        );
    }

    if (dayPlan) {
        return (
            <>
                {header}
                <DayPlanView draft={dayPlan} onChange={setDayPlan} onRegenerate={dayPlan.plan_input ? regenerate : null} onNewPlan={newPlan} />
            </>
        );
    }

    return (
        <>
            {header}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-8 md:px-6">
                <h1 className="display-md">Plan my day</h1>
                <p className="mt-1 text-body text-muted-text">Tell us your time and interests — we'll build a timed plan from real places, checked against opening hours and the weather.</p>

                {gen.phase === DayPlanPhases.TOO_FEW && gen.tooFew && (
                    <div className="mt-4 rounded-xl border border-hairline p-4">
                        <EmptyState icon={SearchX} title="Not enough to plan" description={gen.tooFew.message} className="pt-2" />
                        <ul className="mx-auto max-w-[320px] list-disc space-y-1 pl-5 text-sm text-body">
                            {gen.tooFew.suggestions.map((s) => (
                                <li key={s}>{s}</li>
                            ))}
                        </ul>
                    </div>
                )}
                {gen.phase === DayPlanPhases.ERROR && gen.error && (
                    <div className="mt-4 flex items-start gap-2 rounded-[10px] bg-error/10 px-3 py-2.5 text-sm text-ink">
                        <AlertTriangle className="mt-0.5 size-4 flex-none text-error" />
                        <span className="flex-1">{gen.error}</span>
                        {lastInput.current && (
                            <Button size="sm" variant="ghost" onClick={() => run(lastInput.current!)}>
                                Try again
                            </Button>
                        )}
                    </div>
                )}
                {!online && (
                    <div className="mt-4 flex items-center gap-2 rounded-[10px] bg-surface-card px-3 py-2.5 text-sm text-ink">
                        <WifiOff className="size-4 flex-none text-muted-text" /> The day planner needs a connection.
                    </div>
                )}

                <div className="mt-5">
                    <DayPlanForm key={String(defaults.date) + defaults.start_time} defaultValues={defaults} lang={prefs.language} near={location} listName={listName} disabled={!online} onSubmit={submit} />
                </div>
            </div>
        </>
    );
}
