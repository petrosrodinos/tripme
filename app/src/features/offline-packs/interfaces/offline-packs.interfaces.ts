import type { OfflinePackConversation, OfflinePackPlace } from "@/lib/offline-store";
import type { PlaceList } from "@/features/lists/interfaces/lists.interfaces";

export const OfflinePackSources = { AREA: "AREA", LIST: "LIST", ROUTE: "ROUTE" } as const;
export type OfflinePackSource = (typeof OfflinePackSources)[keyof typeof OfflinePackSources];

export const OfflinePackStatuses = { BUILDING: "BUILDING", READY: "READY", FAILED: "FAILED" } as const;
export type OfflinePackStatus = (typeof OfflinePackStatuses)[keyof typeof OfflinePackStatuses];

/** How the user picks the area in the "Download for offline" composer. */
export const PackAreaModes = { VIEW: "VIEW", RADIUS: "RADIUS", LIST: "LIST" } as const;
export type PackAreaMode = (typeof PackAreaModes)[keyof typeof PackAreaModes];

/** Pack radii (the API accepts areas up to 20 × 20 km). */
export const PACK_RADIUS_OPTIONS = [1000, 2000, 5000, 10000] as const;
export const PACK_MAX_SIDE_KM = 20;
/** Content older than this is labelled "Saved N days ago" (§3.13). */
export const PACK_STALE_DAYS = 7;

export interface PackBBox {
    min_lat: number;
    min_lng: number;
    max_lat: number;
    max_lng: number;
}

export interface PackSourceInput {
    source: OfflinePackSource;
    bbox?: PackBBox;
    source_id?: string;
    include_food?: boolean;
    lang?: string;
}

export interface CreatePackInput extends PackSourceInput {
    name: string;
}

export interface PackPreview {
    place_count: number;
    estimated_bytes: number;
    bbox: { minLat: number; minLng: number; maxLat: number; maxLng: number };
    max_places: number;
}

/** Server-side pack record (the content itself is assembled on download). */
export interface OfflinePack {
    id: string;
    user_uuid: string;
    name: string;
    source: OfflinePackSource;
    source_id: string | null;
    bbox: { minLat: number; minLng: number; maxLat: number; maxLng: number };
    language: string;
    include_food: boolean;
    status: OfflinePackStatus;
    place_count: number;
    size_bytes: number;
    error: string | null;
    built_at: string | null;
    expires_at: string;
    created_at: string;
    updated_at: string;
    expired: boolean;
}

export interface OfflinePackListResponse {
    data: OfflinePack[];
    meta: { total_bytes: number; max_packs: number };
}

export interface PackDataPage {
    places: OfflinePackPlace[];
    conversations: OfflinePackConversation[];
    lists?: PlaceList[];
    meta: { pack_id: string; built_at: string | null; expires_at: string; total: number; next_cursor: string | null };
}

/** A pack saved on this device, without its (large) content. */
export interface LocalPackSummary {
    id: string;
    name: string;
    saved_at: string;
    built_at: string | null;
    expires_at: string | null;
    place_count: number;
    conversation_count: number;
    size_bytes: number;
}

/** One row of "Offline areas": the server record and / or the copy on this device. */
export interface OfflinePackEntry {
    id: string;
    name: string;
    server: OfflinePack | null;
    local: LocalPackSummary | null;
    expired: boolean;
}

export interface OfflinePacksOverview {
    entries: OfflinePackEntry[];
    /** Bytes used by packs on this device. */
    local_bytes: number;
    max_packs: number;
    /** False when the server list couldn't be loaded (offline): only local packs are shown. */
    server_loaded: boolean;
}

export const PackDownloadPhases = { BUILDING: "BUILDING", DOWNLOADING: "DOWNLOADING", SAVING: "SAVING", FAILED: "FAILED" } as const;
export type PackDownloadPhase = (typeof PackDownloadPhases)[keyof typeof PackDownloadPhases];

export interface PackDownloadProgress {
    phase: PackDownloadPhase;
    /** Places downloaded so far / total (downloading phase). */
    done: number;
    total: number;
    error?: string;
}
