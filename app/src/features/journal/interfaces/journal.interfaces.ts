import type { PlaceCategory } from "@/features/places/interfaces/places.interfaces";

export interface UserPlaceState {
    place_id: string;
    note: string | null;
    visited: boolean;
    visited_at: string | null;
}

export interface UpdateUserPlaceInput {
    note?: string | null;
    visited?: boolean;
    visited_at?: string;
}

export interface JournalPhoto {
    id: string;
    caption: string | null;
    taken_at: string | null;
    created_at: string;
    url: string;
}

export const JOURNAL_MAX_PHOTOS_PER_PLACE = 10;
export const NOTE_MAX_LENGTH = 500;

/** Place facts sent with a visited change so the journal can show it optimistically (offline). */
export interface VisitedPlaceSnapshot {
    name: string;
    category: PlaceCategory;
    lat: number;
    lng: number;
    thumbnail_url?: string | null;
}

export interface JournalEntryPhoto {
    id: string;
    caption: string | null;
    taken_at: string | null;
    created_at: string;
    /** Short-lived signed URL; null when storage could not sign it. */
    url: string | null;
}

export interface JournalEntry {
    place_id: string;
    name: string;
    category: PlaceCategory;
    lat: number;
    lng: number;
    city: string | null;
    country: string | null;
    country_code: string | null;
    thumbnail_url: string | null;
    note: string | null;
    visited_at: string | null;
    photos: JournalEntryPhoto[];
}

export interface JournalStats {
    places: number;
    cities: number;
    countries: number;
}

export interface JournalQuery {
    /** YYYY-MM-DD (inclusive). */
    from?: string;
    /** YYYY-MM-DD (inclusive). */
    to?: string;
    cursor?: number;
    limit?: number;
}

export interface JournalPage {
    data: JournalEntry[];
    meta: { total: number; next_cursor: string | null; stats: JournalStats };
}

export interface VisitedMapPlace {
    place_id: string;
    name: string;
    category: PlaceCategory;
    lat: number;
    lng: number;
    visited_at: string | null;
}

export interface RecapQuery {
    from?: string;
    to?: string;
    /** List id or "default" (Favorites). When set, from / to are ignored by the API. */
    list_id?: string;
}

export interface RecapPlace {
    index: number;
    place_id: string;
    name: string;
    category: PlaceCategory;
    lat: number;
    lng: number;
    city: string | null;
    country: string | null;
    visited_at: string | null;
    note: string | null;
    photo_url: string | null;
}

export interface JournalRecap {
    title: string;
    from: string | null;
    to: string | null;
    /** data: URL of the static map (Google Maps Static API, rendered by the API); null if unavailable. */
    static_map: string | null;
    places: RecapPlace[];
}

export const JournalExportFormats = { CSV: "csv", GPX: "gpx" } as const;
export type JournalExportFormat = (typeof JournalExportFormats)[keyof typeof JournalExportFormats];
