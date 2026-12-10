export const Integrations = {
    GOOGLE_PLACES: 'GOOGLE_PLACES',
    GOOGLE_ROUTES: 'GOOGLE_ROUTES',
    GOOGLE_STATIC_MAPS: 'GOOGLE_STATIC_MAPS',
    WIKIPEDIA: 'WIKIPEDIA',
    WIKIDATA: 'WIKIDATA',
    AI: 'AI',
    WEB_SEARCH: 'WEB_SEARCH',
    WEATHER: 'WEATHER',
    STORAGE: 'STORAGE',
    GEOCODING: 'GEOCODING',
} as const;
export type IntegrationName = (typeof Integrations)[keyof typeof Integrations];

/** Env var holding the daily call budget of each integration (§4.3). */
export const IntegrationBudgetEnv: Partial<Record<IntegrationName, string>> = {
    GOOGLE_PLACES: 'BUDGET_GOOGLE_PLACES_DAILY',
    GOOGLE_ROUTES: 'BUDGET_GOOGLE_ROUTES_DAILY',
    GOOGLE_STATIC_MAPS: 'BUDGET_GOOGLE_STATIC_MAPS_DAILY',
    AI: 'BUDGET_AI_DAILY',
    WEB_SEARCH: 'BUDGET_WEB_SEARCH_DAILY',
    WEATHER: 'BUDGET_WEATHER_DAILY',
};

export const UsageMetrics = {
    QA_QUESTIONS: 'qa.questions',
    QA_FAILED: 'qa.failed',
    QA_WEB_SEARCHES: 'qa.web_searches',
    QA_TOKENS: 'qa.tokens',
    QA_LATENCY_MS: 'qa.latency_ms_total',
    SUMMARY_GENERATED: 'summary.generated',
    SUMMARY_CACHE_HIT: 'summary.cache_hit',
    SUMMARY_NO_SOURCES: 'summary.no_sources',
    SUMMARY_FAILED: 'summary.failed',
    NEARBY_REQUESTS: 'nearby.requests',
    NEARBY_CACHE_HIT: 'nearby.cache_hit',
    DAY_PLAN: 'day_plan', // dimension: success | failed | repaired | too_few
    PHOTO_LOOKUP: 'photo_lookup', // dimension: high | medium | none | error
    WEATHER_REQUESTS: 'weather.requests',
    WEATHER_CACHE_HIT: 'weather.cache_hit',
    OFFLINE_PACK_BUILT: 'offline_pack.built',
    OFFLINE_PACK_FAILED: 'offline_pack.failed',
    OFFLINE_PACK_BYTES: 'offline_pack.bytes_total',
} as const;
