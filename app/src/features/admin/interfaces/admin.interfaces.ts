import type { PlaceCategory } from "@/features/places/interfaces/places.interfaces";

export const IntegrationNames = {
    GOOGLE_PLACES: "GOOGLE_PLACES",
    GOOGLE_ROUTES: "GOOGLE_ROUTES",
    GOOGLE_STATIC_MAPS: "GOOGLE_STATIC_MAPS",
    WIKIPEDIA: "WIKIPEDIA",
    WIKIDATA: "WIKIDATA",
    AI: "AI",
    WEB_SEARCH: "WEB_SEARCH",
    WEATHER: "WEATHER",
    STORAGE: "STORAGE",
    GEOCODING: "GEOCODING",
} as const;
export type IntegrationName = (typeof IntegrationNames)[keyof typeof IntegrationNames];

export const IntegrationStatuses = { OK: "OK", IDLE: "IDLE", DEGRADED: "DEGRADED", DOWN: "DOWN", BUDGET_EXHAUSTED: "BUDGET_EXHAUSTED" } as const;
export type IntegrationStatus = (typeof IntegrationStatuses)[keyof typeof IntegrationStatuses];

export interface IntegrationHealth {
    integration: IntegrationName;
    status: IntegrationStatus;
    circuit_open: boolean;
    budget: number | null;
    budget_exhausted: boolean;
    calls_today: number;
    errors_today: number;
    /** Percent, one decimal. */
    error_rate_today: number;
    p95_ms_today: number;
    calls_7d: number;
    errors_7d: number;
    tokens_today: number;
    last_success_at: string | null;
    last_error_at: string | null;
    last_error: string | null;
}

export interface UsageDay {
    date: string;
    ai_tokens: number;
    qa: { questions: number; web_searches: number; tokens: number; failures: number; failure_rate: number; avg_latency_ms: number };
    summaries: { generated: number; cache_hits: number; no_sources: number; failed: number };
    nearby: { requests: number; cache_hit_rate: number };
    day_plans: { success: number; repaired: number; failed: number; too_few: number };
    photo_lookups: { high: number; medium: number; none: number; error: number };
    weather: { requests: number; cache_hit_rate: number };
    offline_packs: { built: number; failed: number; avg_bytes: number };
}

export interface UsageCallRow {
    date: string;
    integration: IntegrationName;
    sku: string;
    calls: number;
    errors: number;
    cache_hits: number;
    cache_hit_rate: number;
    p95_ms: number;
    avg_ms: number;
    tokens: number;
}

export interface UsageStats {
    days: number;
    daily: UsageDay[];
    calls: UsageCallRow[];
}

export const JobStatuses = { PENDING: "PENDING", RUNNING: "RUNNING", DONE: "DONE", FAILED: "FAILED" } as const;
export type JobStatus = (typeof JobStatuses)[keyof typeof JobStatuses];

export interface BackgroundJob {
    id: string;
    type: string;
    payload: Record<string, unknown>;
    status: JobStatus;
    priority: number;
    attempts: number;
    max_attempts: number;
    run_after: string;
    locked_at: string | null;
    last_error: string | null;
    dedupe_key: string | null;
    created_at: string;
    updated_at: string;
    finished_at: string | null;
}

export interface JobsQuery {
    status?: JobStatus;
    type?: string;
}

export interface JobsPage {
    data: BackgroundJob[];
    meta: { total: number; next_cursor: string | null; counts: Partial<Record<JobStatus, number>>; types: string[] };
}

export const SummaryStatuses = { GENERATING: "GENERATING", READY: "READY", FAILED: "FAILED", NO_SOURCES: "NO_SOURCES", HIDDEN: "HIDDEN" } as const;
export type SummaryStatus = (typeof SummaryStatuses)[keyof typeof SummaryStatuses];

export const SummaryLengths = { SHORT: "SHORT", LONG: "LONG" } as const;
export type SummaryLength = (typeof SummaryLengths)[keyof typeof SummaryLengths];

export interface AdminSummary {
    id: string;
    place_uuid: string;
    language: string;
    length: SummaryLength;
    content: string;
    model: string | null;
    prompt_version: string;
    status: SummaryStatus;
    error: string | null;
    generated_at: string;
    place: { id: string; name: string; primary_category: PlaceCategory };
}

export interface SummariesQuery {
    q?: string;
    status?: SummaryStatus;
}

export interface SummariesPage {
    data: AdminSummary[];
    meta: { total: number; next_cursor: string | null };
}

export interface SummaryActionInput {
    placeId: string;
    lang?: string;
    length?: SummaryLength;
}
