import type { PlaceCategory, PlaceSource } from 'generated/prisma';
import type { GooglePlace } from '@/integrations/google/interfaces/google.interfaces';
import type { WikiGeoResult } from '@/integrations/wikimedia/interfaces/wikimedia.interfaces';
import type { LatLng } from '@/shared/utils/geo/geo.utils';
import type { NormalizedHours, OpenState } from '@/shared/utils/time/opening-hours.utils';

/** A POI after merging sources, before persistence. */
export interface PoiCandidate {
    name: string;
    location: LatLng;
    category: PlaceCategory;
    google?: GooglePlace;
    wiki?: WikiGeoResult;
}

export type PlaceThumbnail = { kind: 'google'; ref: string } | { kind: 'url'; url: string } | null;

/** A merged, persisted POI as cached for an area (distance-independent). */
export interface StoredPoi {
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
    thumbnail: PlaceThumbnail;
    hours: NormalizedHours | null;
    utc_offset_minutes: number | null;
    notability: number;
    short_address: string | null;
    description: string | null;
}

/** Nearby/list row returned to clients. */
export interface PoiListItem extends Omit<StoredPoi, 'hours'> {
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
    };
}
