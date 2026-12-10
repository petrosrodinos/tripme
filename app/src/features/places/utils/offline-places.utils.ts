import type { OfflinePackPlace } from "@/lib/offline-store";
import { distanceMeters } from "@/lib/geo";
import { INDOOR_CATEGORIES, type LatLng, type NearbyQuery, type NearbyResponse, type PlaceDetails, type PoiListItem } from "../interfaces/places.interfaces";

const DEFAULT_VISIT: Record<string, number> = { MUSEUM: 90, HISTORIC: 60, CULTURE: 60, NATURE: 45, LANDMARK: 20, RELIGIOUS: 20, VIEWPOINT: 15, FOOD: 60, OTHER: 30 };

export const packPlaceToListItem = (p: OfflinePackPlace, from: LatLng): PoiListItem => ({
    id: p.id,
    name: p.name,
    category: p.category,
    lat: p.lat,
    lng: p.lng,
    google_place_id: p.google_place_id,
    wikipedia: p.wikipedia ? { title: p.wikipedia.title, lang: p.wikipedia.lang ?? "en" } : null,
    wikidata_id: null,
    sources: p.sources,
    rating: null,
    rating_count: null,
    utc_offset_minutes: null,
    notability: p.notability,
    short_address: [p.city, p.country].filter(Boolean).join(", ") || null,
    description: p.wikipedia?.description ?? null,
    distance_m: Math.round(distanceMeters(from, p)),
    bearing: 0,
    open_state: { open_now: null },
    hours_known: false,
    indoor: INDOOR_CATEGORIES.includes(p.category),
    wikipedia_only: !p.google_place_id,
    score: p.notability,
    thumbnail_url: p.thumbnail_url,
});

/** Nearby results computed on the device from offline packs (GPS works without data). */
export const offlineNearby = (places: OfflinePackPlace[], query: NearbyQuery): NearbyResponse => {
    const from = { lat: query.lat, lng: query.lng };
    let items = places
        .filter((p) => query.categories.includes(p.category))
        .map((p) => packPlaceToListItem(p, from))
        .filter((p) => p.distance_m <= query.radius);
    if (query.sort === "nearest") items = items.sort((a, b) => a.distance_m - b.distance_m);
    else items = items.sort((a, b) => b.notability - a.notability - (a.distance_m - b.distance_m) / Math.max(query.radius, 1));
    return {
        data: items,
        meta: {
            center: from,
            radius_m: query.radius,
            categories: query.categories,
            sort: query.sort,
            degraded: ["offline"],
            cached: true,
            generated_at: new Date().toISOString(),
            total: items.length,
            next_cursor: null,
            offline: true,
        },
    };
};

export const packPlaceToDetails = (p: OfflinePackPlace, from: LatLng | null): PlaceDetails => ({
    id: p.id,
    name: p.name,
    category: p.category,
    lat: p.lat,
    lng: p.lng,
    distance_m: from ? Math.round(distanceMeters(from, p)) : null,
    google_place_id: p.google_place_id,
    wikidata_id: null,
    sources: p.sources,
    wikipedia_only: !p.google_place_id,
    indoor: INDOOR_CATEGORIES.includes(p.category),
    default_visit_minutes: DEFAULT_VISIT[p.category] ?? 30,
    address: [p.city, p.country].filter(Boolean).join(", ") || null,
    short_address: null,
    hours: null,
    open_state: { open_now: null },
    utc_offset_minutes: null,
    rating: null,
    rating_count: null,
    website: null,
    website_domain: null,
    phone: null,
    price_level: null,
    wheelchair_accessible_entrance: null,
    editorial_summary: null,
    google_maps_uri: null,
    business_status: null,
    photos: p.thumbnail_url ? [{ source: "wikipedia", url: p.thumbnail_url, thumbnail_url: p.thumbnail_url, attributions: [{ name: "Wikimedia Commons" }] }] : [],
    wikipedia: p.wikipedia ? { title: p.wikipedia.title, lang: p.wikipedia.lang ?? "en", url: p.wikipedia.url ?? "", description: p.wikipedia.description } : null,
    facts: p.facts ? { ...p.facts, is_unesco: p.facts.heritage.some((h) => /unesco|world heritage/i.test(h)) } : null,
    source_links: [
        ...(p.wikipedia?.url ? [{ type: "WIKIPEDIA" as const, label: "Wikipedia", url: p.wikipedia.url, license: "CC BY-SA" }] : []),
        ...(p.facts?.url ? [{ type: "WIKIDATA" as const, label: "Wikidata", url: p.facts.url }] : []),
    ],
    freshness: { google_fetched_at: null, wikipedia_fetched_at: null, wikidata_fetched_at: null, failed_sources: [] },
    user_state: { ...p.user_state, latest_conversation: null, photo_count: 0 },
    offline: true,
    summary: p.summary
        ? {
              status: "READY",
              place_id: p.id,
              language: p.summary.language,
              length: "SHORT",
              content: p.summary.content,
              source_refs: p.summary.source_refs,
              uses_wikipedia: p.sources.includes("WIKIPEDIA"),
              model: null,
              generated_at: p.summary.generated_at,
              cached: true,
          }
        : null,
});
