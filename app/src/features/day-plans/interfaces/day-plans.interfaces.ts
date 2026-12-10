import type { PlaceCategory } from "@/features/places/interfaces/places.interfaces";
import type { TravelMode } from "@/features/users/interfaces/users.interfaces";
import type { RouteLeg, RouteStop, ScheduledStop, ScheduleResult, Waypoint } from "@/features/routes/interfaces/routes.interfaces";

export const Paces = { RELAXED: "RELAXED", NORMAL: "NORMAL", PACKED: "PACKED" } as const;
export type Pace = (typeof Paces)[keyof typeof Paces];

export const PlanEndModes = { SAME: "same", PLACE: "place", ANYWHERE: "anywhere" } as const;
export type PlanEndMode = (typeof PlanEndModes)[keyof typeof PlanEndModes];

export const PlanProgressSteps = {
    FINDING_PLACES: "finding_places",
    CHECKING_HOURS: "checking_hours",
    PLANNING: "planning",
    ROUTING: "routing",
    REPAIRING: "repairing",
} as const;
export type PlanProgressStep = (typeof PlanProgressSteps)[keyof typeof PlanProgressSteps];

export const DAY_PLAN_LIMITS = { minHours: 1, maxHours: 12, interestsMax: 300 } as const;

/** POST /day-plans body (§3.9). */
export interface DayPlanInput {
    start: Waypoint;
    end_mode: PlanEndMode;
    end?: Waypoint;
    /** Local date at the start, YYYY-MM-DD. */
    date: string;
    /** Local HH:mm. */
    start_time: string;
    duration_hours?: number;
    end_time?: string;
    mode: TravelMode;
    categories?: PlaceCategory[];
    interests?: string;
    pace?: Pace;
    coffee_break?: boolean;
    lunch_break?: boolean;
    free_only?: boolean;
    wheelchair_only?: boolean;
    prefer_indoor_if_rain?: boolean;
    list_id?: string;
    lang?: string;
}

export interface PlanProgress {
    step: PlanProgressStep;
    message: string;
}

export interface PlanStopWeather {
    temperature_c: number;
    weather_code: number;
    precipitation_probability: number | null;
}

export interface PlanScheduledStop extends ScheduledStop {
    thumbnail_url?: string | null;
    weather?: PlanStopWeather | null;
    rain_warning?: boolean;
}

export interface DayPlan {
    title: string;
    ai_generated: boolean;
    date: string;
    mode: TravelMode;
    start: Waypoint;
    end_mode: PlanEndMode;
    end: Waypoint | null;
    window: { start_at: string; end_at: string; start_local: string; end_local: string };
    schedule: Omit<ScheduleResult, "stops"> & { stops: PlanScheduledStop[] };
    legs: RouteLeg[];
    encoded_polyline: string;
    distance_m: number;
    duration_s: number;
    sun: { sunrise: string; sunset: string; golden_hour: string; sunset_local: string };
    weather_attribution: { text: string; url: string; license: string } | null;
    rain_expected: boolean;
    notes: string[];
    stops_for_save: RouteStop[];
    plan_input: DayPlanInput;
}

export interface TooFewResult {
    message: string;
    suggestions: string[];
}

export interface AlternativeStopInput {
    stops: RouteStop[];
    index: number;
    mode: TravelMode;
    exclude?: string[];
    lang?: string;
}

export interface AlternativeStopResult {
    stop: (RouteStop & { thumbnail_url?: string | null }) | null;
    message?: string;
}

export const DayPlanPhases = { IDLE: "idle", RUNNING: "running", DONE: "done", TOO_FEW: "too_few", ERROR: "error" } as const;
export type DayPlanPhase = (typeof DayPlanPhases)[keyof typeof DayPlanPhases];

export interface DayPlanStreamState {
    phase: DayPlanPhase;
    steps: PlanProgress[];
    plan: DayPlan | null;
    tooFew: TooFewResult | null;
    error: string | null;
}
