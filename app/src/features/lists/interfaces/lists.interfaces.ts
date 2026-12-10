import type { PlaceCategory } from "@/features/places/interfaces/places.interfaces";

export const DEFAULT_LIST_ALIAS = "default";

export interface PlaceList {
    id: string;
    user_uuid: string;
    name: string;
    emoji: string | null;
    is_default: boolean;
    position: number;
    item_count: number;
    created_at: string;
    updated_at: string;
    mosaic: { category: PlaceCategory; thumbnail_url: string | null }[];
}

export const ListItemSorts = { ADDED: "added", NAME: "name", DISTANCE: "distance", CUSTOM: "custom" } as const;
export type ListItemSort = (typeof ListItemSorts)[keyof typeof ListItemSorts];

export interface ListItem {
    place_id: string;
    name: string;
    category: PlaceCategory;
    lat: number;
    lng: number;
    thumbnail_url: string | null;
    position: number;
    added_at: string;
    distance_m: number | null;
    note: string | null;
    visited: boolean;
    visited_at: string | null;
}

export interface ListItemsQuery {
    sort?: ListItemSort;
    q?: string;
    category?: PlaceCategory;
    lat?: number;
    lng?: number;
    cursor?: number;
    limit?: number;
}

export interface ListItemsPage {
    list: Omit<PlaceList, "mosaic">;
    data: ListItem[];
    meta: { total: number; next_cursor: string | null };
}

export interface PlaceListMembership {
    id: string;
    name: string;
    emoji: string | null;
    is_default: boolean;
    item_count: number;
    contains: boolean;
}

export interface SavedPlace {
    place_id: string;
    name: string;
    category: PlaceCategory;
    lat: number;
    lng: number;
    list_ids: string[];
    is_favorite: boolean;
}

export interface CreateListInput {
    name: string;
    emoji?: string | null;
}

/** Snapshot sent with "add to list" so the item renders offline before the server confirms. */
export interface PlaceSnapshot {
    place_id: string;
    name: string;
    category: PlaceCategory;
    lat: number;
    lng: number;
    thumbnail_url?: string | null;
}
