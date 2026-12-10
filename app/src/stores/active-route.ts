import { create } from "zustand";
import { devtools, persist } from "zustand/middleware";
import type { PlaceSnapshot } from "@/features/lists/interfaces/lists.interfaces";
import type { LatLng, PlaceCategory } from "@/features/places/interfaces/places.interfaces";
import type { TravelMode } from "@/features/users/interfaces/users.interfaces";
import type { RouteStop, Waypoint } from "@/features/routes/interfaces/routes.interfaces";
import type { DayPlan } from "@/features/day-plans/interfaces/day-plans.interfaces";

const STORE_KEY = "tripme-active-route";

export const MAX_ROUTE_STOPS = 5;

/** A route end: the user's live location, or a chosen place. */
export type RouteEndpoint = { type: "current" } | ({ type: "place"; category?: PlaceCategory } & Waypoint);

export const RouteViews = { PLAN: "plan", RESULT: "result" } as const;
export type RouteView = (typeof RouteViews)[keyof typeof RouteViews];

/** Editable day plan (generated or opened from a saved plan). */
export interface DayPlanDraft {
    /** Saved route id when opened from Routes. */
    savedId: string | null;
    title: string;
    mode: TravelMode;
    start: Waypoint;
    /** Null = "anywhere" (ends at the last stop). */
    end: Waypoint | null;
    departure_at: string;
    stops: (RouteStop & { thumbnail_url?: string | null })[];
    /** Place ids already rejected per slot for "Suggest another". */
    rejected: string[];
    /** Untouched plan from the generator (shown until the first edit). */
    generated: DayPlan | null;
    edited: boolean;
    plan_input: Record<string, unknown> | null;
}

/** Planner fields (Routes screen); persisted so an open route survives tab switches and reloads. */
export interface RoutePlannerState {
    view: RouteView;
    origin: RouteEndpoint;
    destination: RouteEndpoint | null;
    /** Null = the user's default travel mode. */
    mode: TravelMode | null;
    /** ISO "Leave at…"; null = leave now. */
    departureAt: string | null;
    /** Null = mode default corridor. */
    corridor: number | null;
    /** Null = the default sight categories. */
    categories: PlaceCategory[] | null;
    altIndex: number;
    /** Visit minutes per stop place id (defaults by category on the server). */
    visitMinutes: Record<string, number>;
    /** Live location frozen when the route was shown, for "My location" ends. */
    anchor: LatLng | null;
    /** Saved route currently open (Save updates it). */
    savedId: string | null;
    savedName: string | null;
}

/**
 * The route currently open in Routes, shared with the place sheet so "Add as stop" can re-route
 * through a POI (§3.4, §3.7). Also holds the planner fields and the day plan draft.
 */
interface ActiveRouteState extends RoutePlannerState {
    /** True while a computed route is shown. */
    active: boolean;
    stops: PlaceSnapshot[];
    dayPlan: DayPlanDraft | null;
    setActive: (active: boolean) => void;
    setStops: (stops: PlaceSnapshot[]) => void;
    addStop: (stop: PlaceSnapshot) => void;
    removeStop: (placeId: string) => void;
    reset: () => void;
    patchPlanner: (patch: Partial<RoutePlannerState>) => void;
    setDayPlan: (dayPlan: DayPlanDraft | null) => void;
}

export const PLANNER_DEFAULTS: RoutePlannerState = {
    view: RouteViews.PLAN,
    origin: { type: "current" },
    destination: null,
    mode: null,
    departureAt: null,
    corridor: null,
    categories: null,
    altIndex: 0,
    visitMinutes: {},
    anchor: null,
    savedId: null,
    savedName: null,
};

export const useActiveRouteStore = create<ActiveRouteState>()(
    devtools(
        persist(
            (set) => ({
                ...PLANNER_DEFAULTS,
                active: false,
                stops: [],
                dayPlan: null,
                setActive: (active) => set({ active }),
                setStops: (stops) => set({ stops: stops.slice(0, MAX_ROUTE_STOPS) }),
                addStop: (stop) => set((s) => (s.stops.length >= MAX_ROUTE_STOPS || s.stops.some((x) => x.place_id === stop.place_id) ? s : { stops: [...s.stops, stop] })),
                removeStop: (placeId) => set((s) => ({ stops: s.stops.filter((x) => x.place_id !== placeId) })),
                reset: () => set({ ...PLANNER_DEFAULTS, active: false, stops: [] }),
                patchPlanner: (patch) => set(patch),
                setDayPlan: (dayPlan) => set({ dayPlan }),
            }),
            { name: STORE_KEY },
        ),
        { name: STORE_KEY },
    ),
);

export const getActiveRouteStoreState = () => useActiveRouteStore.getState();
