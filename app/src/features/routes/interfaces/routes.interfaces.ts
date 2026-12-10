import type { LatLng, PlaceCategory } from "@/features/places/interfaces/places.interfaces";
import type { TravelMode } from "@/features/users/interfaces/users.interfaces";

export const RouteKinds = { ROUTE: "ROUTE", DAY_PLAN: "DAY_PLAN" } as const;
export type RouteKind = (typeof RouteKinds)[keyof typeof RouteKinds];

/** Opening-hours check result for one stop (§3.8). */
export const VisitStatuses = {
    OPEN: "OPEN",
    CLOSES_DURING: "CLOSES_DURING",
    NOT_OPEN_YET: "NOT_OPEN_YET",
    CLOSED: "CLOSED",
    UNKNOWN: "UNKNOWN",
} as const;
export type VisitStatus = (typeof VisitStatuses)[keyof typeof VisitStatuses];

export const ScheduleFixTypes = { REORDER: "reorder", DEPART: "depart", REMOVE: "remove", NONE: "none" } as const;
export type ScheduleFixType = (typeof ScheduleFixTypes)[keyof typeof ScheduleFixTypes];

/** Limits mirrored from the API (`Limits.routes`). */
export const ROUTE_LIMITS = {
    maxStops: 5,
    maxDayPlanStops: 12,
    corridorMin: 100,
    corridorMax: 10000,
    maxDepartureDaysAhead: 7,
    minVisitMinutes: 5,
    maxVisitMinutes: 360,
} as const;

export const CORRIDOR_DEFAULTS: Record<TravelMode, number> = { WALK: 300, BICYCLE: 1000, DRIVE: 3000 };
/** "Next POI" proximity notice distance per mode (§3.7). */
export const PROXIMITY_METERS: Record<TravelMode, number> = { WALK: 200, BICYCLE: 500, DRIVE: 1000 };
/** Corridor slider stops between 100 m and 10 km. */
export const CORRIDOR_STEPS = [100, 200, 300, 500, 750, 1000, 1500, 2000, 3000, 5000, 7500, 10000] as const;

export interface Waypoint extends LatLng {
    label: string;
    /** Internal place id. */
    place_id?: string;
    google_place_id?: string;
}

export interface RouteStop extends Waypoint {
    visit_minutes?: number;
    category?: PlaceCategory | string;
    why?: string;
    is_break?: boolean;
}

export interface ComputeRouteInput {
    origin: Waypoint;
    destination: Waypoint;
    stops?: RouteStop[];
    mode: TravelMode;
    /** ISO; omitted for "Leave now". */
    departure_at?: string;
    lang?: string;
}

export interface RouteLeg {
    distance_m: number;
    duration_s: number;
}

export interface ComputedRoute {
    index: number;
    is_alternative: boolean;
    encoded_polyline: string;
    distance_m: number;
    duration_s: number;
    legs: RouteLeg[];
    description?: string;
    warnings?: string[];
}

export interface ComputeRouteResponse {
    data: ComputedRoute[];
    departure_at: string;
}

export interface RoutePoisInput {
    polyline: string;
    mode: TravelMode;
    corridor_m?: number;
    categories?: PlaceCategory[];
    duration_s?: number;
    departure_at?: string;
    lang?: string;
}

export interface RoutePoi {
    order: number;
    id: string;
    name: string;
    category: PlaceCategory;
    lat: number;
    lng: number;
    rating: number | null;
    rating_count: number | null;
    sources: string[];
    wikipedia_only: boolean;
    indoor: boolean;
    thumbnail_url: string | null;
    along_m: number;
    offset_m: number;
    detour_minutes: number;
    pass_at: string | null;
    closed_when_passing: boolean | null;
}

export interface RoutePoisResponse {
    data: RoutePoi[];
    meta: { corridor_m: number; categories: PlaceCategory[]; length_m: number; degraded: string[]; total: number };
}

export interface VisitCheck {
    status: VisitStatus;
    opens_at?: string;
    closes_at?: string;
    minutes_available?: number;
    wait_minutes?: number;
}

export interface ScheduledStop extends RouteStop {
    index: number;
    visit_minutes: number;
    arrival_at: string;
    leave_at: string;
    /** Local "HH:mm" in the place's time zone. */
    arrival_local: string;
    leave_local: string;
    travel_from_previous_s: number;
    check: VisitCheck;
    issue: boolean;
    message: string | null;
}

export interface ScheduleResult {
    departure_at: string;
    end_at: string;
    end_local: string;
    total_s: number;
    travel_s: number;
    utc_offset_minutes: number;
    issues: number;
    stops: ScheduledStop[];
    legs_s: number[];
    encoded_polyline?: string;
    distance_m?: number;
}

export interface ScheduleBrief {
    issues: number;
    total_s: number;
    end_at: string;
    end_local: string;
}

export interface ScheduleFixProposal {
    type: ScheduleFixType;
    label?: string;
    reason?: string;
    departure_at?: string;
    stops?: RouteStop[];
    before?: ScheduleBrief;
    after?: ScheduleBrief & { schedule: ScheduleResult };
    removed?: { label: string; place_id?: string }[];
}

export interface SavedRouteSummary {
    id: string;
    name: string;
    kind: RouteKind;
    travel_mode: TravelMode;
    origin: Waypoint;
    destination: Waypoint;
    departure_at: string | null;
    distance_m: number;
    duration_s: number;
    stop_count: number;
    created_at: string;
    updated_at: string;
}

export interface SavedRoutesResponse {
    data: SavedRouteSummary[];
    meta: { total: number; next_cursor: string | null };
}

export interface SavedRoute extends Omit<SavedRouteSummary, "stop_count"> {
    stops: RouteStop[];
    corridor_m: number;
    categories: PlaceCategory[];
    plan_input: Record<string, unknown> | null;
    encoded_polyline: string;
}

export interface SaveRouteInput extends ComputeRouteInput {
    name: string;
    kind?: RouteKind;
    corridor_m?: number;
    categories?: PlaceCategory[];
    plan_input?: Record<string, unknown>;
    encoded_polyline?: string;
    distance_m?: number;
    duration_s?: number;
}

export interface UpdateRouteInput {
    name?: string;
    origin?: Waypoint;
    destination?: Waypoint;
    stops?: RouteStop[];
    mode?: TravelMode;
    departure_at?: string | null;
    corridor_m?: number;
    categories?: PlaceCategory[];
}

export interface SavedRoutesQuery {
    kind?: RouteKind;
    limit?: number;
}
