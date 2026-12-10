import { createStore, del, entries, set, clear } from "idb-keyval";
import type { PlaceCategory } from "@/features/places/interfaces/places.interfaces";

/**
 * Offline city packs live only on this device, in their own IndexedDB store (separate from the
 * TanStack Query cache). Screens read them through the same query hooks as online data (§3.13).
 */
const store = createStore("tripme-offline", "packs");

export interface OfflinePackPlace {
    id: string;
    name: string;
    category: PlaceCategory;
    lat: number;
    lng: number;
    google_place_id: string | null;
    coordinates_valid_until: string;
    city: string | null;
    country: string | null;
    sources: ("GOOGLE" | "WIKIPEDIA" | "WIKIDATA")[];
    notability: number;
    thumbnail_url: string | null;
    summary: { content: string; source_refs: { type: string; url?: string; title?: string }[]; generated_at: string; language: string } | null;
    wikipedia: { title: string; lang: string | null; url: string | null; description: string | null } | null;
    facts: { inception: string | null; architects: string[]; heritage: string[]; height_m: number | null; instance_of: string[]; url?: string } | null;
    user_state: { note: string | null; visited: boolean; visited_at: string | null; list_ids: string[]; is_favorite: boolean };
}

export interface OfflinePackConversation {
    id: string;
    place_id: string;
    title: string;
    message_count: number;
    last_message_at: string;
    messages: { id: string; role: "USER" | "ASSISTANT"; content: string; citations: unknown; status: string; created_at: string }[];
}

export interface StoredPack {
    id: string;
    name: string;
    saved_at: string;
    built_at: string | null;
    expires_at: string | null;
    places: OfflinePackPlace[];
    conversations: OfflinePackConversation[];
    size_bytes: number;
}

let cache: Map<string, StoredPack> | null = null;
let placeIndex: Map<string, OfflinePackPlace> | null = null;

const rebuildIndex = () => {
    placeIndex = new Map();
    const now = Date.now();
    // Older packs first so the most recently saved copy of a place wins.
    const packs = [...(cache?.values() ?? [])].sort((a, b) => a.saved_at.localeCompare(b.saved_at));
    for (const pack of packs) {
        for (const place of pack.places) {
            // Google coordinates may only be kept for 30 days (§4.2).
            if (place.google_place_id && new Date(place.coordinates_valid_until).getTime() < now) continue;
            placeIndex.set(place.id, place);
        }
    }
};

export const loadOfflinePacks = async (): Promise<Map<string, StoredPack>> => {
    if (cache) return cache;
    try {
        const all = await entries<string, StoredPack>(store);
        cache = new Map(all);
    } catch {
        cache = new Map();
    }
    rebuildIndex();
    return cache;
};

export const getStoredPacks = async () => [...(await loadOfflinePacks()).values()];

export const getStoredPack = async (id: string) => (await loadOfflinePacks()).get(id) ?? null;

export const saveStoredPack = async (pack: StoredPack) => {
    await loadOfflinePacks();
    await set(pack.id, pack, store);
    cache!.set(pack.id, pack);
    rebuildIndex();
};

export const deleteStoredPack = async (id: string) => {
    await loadOfflinePacks();
    await del(id, store);
    cache!.delete(id);
    rebuildIndex();
};

export const clearOfflineData = async () => {
    try {
        await clear(store);
    } catch {
        /* ignore */
    }
    cache = new Map();
    placeIndex = new Map();
};

export const offlinePlace = async (id: string): Promise<OfflinePackPlace | null> => {
    await loadOfflinePacks();
    return placeIndex?.get(id) ?? null;
};

export const offlinePlaces = async (): Promise<OfflinePackPlace[]> => {
    await loadOfflinePacks();
    return [...(placeIndex?.values() ?? [])];
};

export const offlineConversations = async (placeId?: string): Promise<OfflinePackConversation[]> => {
    const packs = await getStoredPacks();
    const map = new Map<string, OfflinePackConversation>();
    packs.forEach((p) => p.conversations.forEach((c) => (!placeId || c.place_id === placeId) && map.set(c.id, c)));
    return [...map.values()].sort((a, b) => b.last_message_at.localeCompare(a.last_message_at));
};

/** Estimated bytes used by packs on this device. */
export const offlineBytes = async () => (await getStoredPacks()).reduce((sum, p) => sum + p.size_bytes, 0);


/** Removes conversations from every pack on this device (all of them when `ids` is omitted). */
export const removeOfflineConversations = async (ids?: string[]) => {
    const packs = await getStoredPacks();
    const drop = ids ? new Set(ids) : null;
    for (const pack of packs) {
        const kept = drop ? pack.conversations.filter((c) => !drop.has(c.id)) : [];
        if (kept.length !== pack.conversations.length) await saveStoredPack({ ...pack, conversations: kept });
    }
};

/** Asks the browser to keep offline data under storage pressure (§3.13). */
export const requestPersistentStorage = async () => {
    try {
        if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
        return (await navigator.storage?.persist?.()) ?? false;
    } catch {
        return false;
    }
};
