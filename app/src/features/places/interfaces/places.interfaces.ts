export const PlaceCategories = {
    LANDMARK: "LANDMARK",
    MUSEUM: "MUSEUM",
    RELIGIOUS: "RELIGIOUS",
    NATURE: "NATURE",
    VIEWPOINT: "VIEWPOINT",
    HISTORIC: "HISTORIC",
    CULTURE: "CULTURE",
    FOOD: "FOOD",
    OTHER: "OTHER",
} as const;
export type PlaceCategory = (typeof PlaceCategories)[keyof typeof PlaceCategories];

/** Categories the user can filter on (OTHER is internal). */
export const FILTER_CATEGORIES: PlaceCategory[] = ["LANDMARK", "MUSEUM", "RELIGIOUS", "NATURE", "VIEWPOINT", "HISTORIC", "CULTURE", "FOOD"];
export const SIGHT_CATEGORIES: PlaceCategory[] = ["LANDMARK", "MUSEUM", "RELIGIOUS", "NATURE", "VIEWPOINT", "HISTORIC", "CULTURE"];
export const INDOOR_CATEGORIES: PlaceCategory[] = ["MUSEUM", "RELIGIOUS", "CULTURE"];

export const NearbySorts = { RECOMMENDED: "recommended", NEAREST: "nearest", TOP_RATED: "top_rated" } as const;
export type NearbySort = (typeof NearbySorts)[keyof typeof NearbySorts];

export const RADIUS_OPTIONS = [500, 1000, 2000, 5000, 10000] as const;

export interface LatLng {
    lat: number;
    lng: number;
}

export interface OpenState {
    open_now: boolean | null;
    closes_at?: string;
    opens_at?: string;
    closes_soon?: boolean;
}

export type PlaceSource = "GOOGLE" | "WIKIPEDIA" | "WIKIDATA";

export interface PoiListItem {
    id: string;
    name: string;
    category: PlaceCategory;
    lat: number;
    lng: number;
    google_place_id: string | null;
    wikipedia: { title: string; lang: string } | null;
    wikidata_id: string | null;
    sources: PlaceSource[];
    rating: number | null;
    rating_count: number | null;
    utc_offset_minutes: number | null;
    notability: number;
    short_address: string | null;
    description: string | null;
    distance_m: number;
    bearing: number;
    open_state: OpenState;
    hours_known: boolean;
    indoor: boolean;
    wikipedia_only: boolean;
    score: number;
    thumbnail_url: string | null;
}

export interface NearbyResponse {
    data: PoiListItem[];
    meta: {
        center: LatLng;
        radius_m: number;
        categories: string[];
        sort: string;
        degraded: string[];
        cached: boolean;
        generated_at: string;
        total: number;
        next_cursor: string | null;
        /** Set by the client when results come from offline packs. */
        offline?: boolean;
    };
}

export interface NearbyQuery {
    lat: number;
    lng: number;
    radius: number;
    categories: PlaceCategory[];
    sort: NearbySort;
    lang: string;
    boost_indoor?: boolean;
}

export interface PlacePhoto {
    source: "google" | "wikipedia";
    url: string;
    thumbnail_url: string | null;
    width?: number;
    height?: number;
    attributions: { name?: string; displayName?: string; uri?: string }[];
}

export interface PlaceUserState {
    note: string | null;
    visited: boolean;
    visited_at: string | null;
    list_ids: string[];
    is_favorite: boolean;
    latest_conversation: { id: string; message_count: number; last_message_at: string; title: string } | null;
    photo_count: number;
}

export interface PlaceDetails {
    id: string;
    name: string;
    category: PlaceCategory;
    lat: number;
    lng: number;
    distance_m: number | null;
    google_place_id: string | null;
    wikidata_id: string | null;
    sources: PlaceSource[];
    wikipedia_only: boolean;
    indoor: boolean;
    default_visit_minutes: number;
    address: string | null;
    short_address: string | null;
    hours: { weekday_text: string[]; utc_offset_minutes: number | null } | null;
    open_state: OpenState;
    utc_offset_minutes: number | null;
    rating: number | null;
    rating_count: number | null;
    website: string | null;
    website_domain: string | null;
    phone: string | null;
    price_level: string | null;
    wheelchair_accessible_entrance: boolean | null;
    editorial_summary: string | null;
    google_maps_uri: string | null;
    business_status: string | null;
    photos: PlacePhoto[];
    wikipedia: { title: string; lang: string; url: string; description: string | null } | null;
    facts: {
        inception: string | null;
        architects: string[];
        heritage: string[];
        height_m: number | null;
        instance_of: string[];
        is_unesco: boolean;
    } | null;
    source_links: { type: "WIKIPEDIA" | "GOOGLE_PLACES" | "WIKIDATA"; label: string; url: string; license?: string }[];
    freshness: { google_fetched_at: string | null; wikipedia_fetched_at: string | null; wikidata_fetched_at: string | null; failed_sources: string[] };
    user_state: PlaceUserState;
    /** Set by the client when the details come from an offline pack. */
    offline?: boolean;
    summary?: SummaryResult | null;
}

export type SummaryStatus = "READY" | "NO_SOURCES" | "UNAVAILABLE" | "FAILED" | "HIDDEN";
export type SummaryLength = "SHORT" | "LONG";

export interface SummaryResult {
    status: SummaryStatus;
    place_id: string;
    language: string;
    length: SummaryLength;
    content: string | null;
    source_refs: { type: string; url?: string; title?: string }[];
    uses_wikipedia: boolean;
    model: string | null;
    generated_at: string | null;
    cached: boolean;
    thin_sources?: boolean;
}

export interface SearchResult {
    id: string;
    name: string;
    category: PlaceCategory;
    lat: number;
    lng: number;
    address: string | null;
    distance_m: number | null;
    thumbnail_url: string | null;
    is_sight: boolean;
}

export interface AutocompleteSuggestion {
    google_place_id: string;
    text: string;
    main_text: string;
    secondary_text?: string;
    types: string[];
    distance_m?: number;
}

export interface ResolvedPlace {
    id: string;
    name: string;
    lat: number;
    lng: number;
    category: PlaceCategory;
    google_place_id: string;
}

/** A place picked in a form (itinerary entry, partner place): what the agency stores. */
export interface PlaceAddress {
    google_place_id: string;
    name: string;
    address: string | null;
    lat: number;
    lng: number;
    country_code: string | null;
    /** The address in the country's own language (asked with `local`); null when unknown. */
    local_address: string | null;
}

export interface IdentifyResult {
    result: "match" | "possible" | "none";
    confidence: number;
    reason: string;
    place: PoiListItem | null;
    candidates: PoiListItem[];
}
