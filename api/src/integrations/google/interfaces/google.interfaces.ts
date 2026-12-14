import type { NormalizedHours } from '@/shared/utils/time/opening-hours.utils';
import type { LatLng } from '@/shared/utils/geo/geo.utils';

export interface GooglePhotoRef {
    name: string; // places/{id}/photos/{ref}
    width: number;
    height: number;
    attributions: { name: string; uri?: string }[];
}

/** Internal, normalized shape of a Google place (never the raw API shape). */
export interface GooglePlace {
    google_place_id: string;
    name: string;
    location: LatLng;
    types: string[];
    primary_type?: string;
    rating?: number;
    rating_count?: number;
    short_address?: string;
    address?: string;
    /** ISO 3166-1 alpha-2, from the address components (address field mask only). */
    country_code?: string;
    photos: GooglePhotoRef[];
    hours?: NormalizedHours | null;
    utc_offset_minutes?: number | null;
    website?: string;
    phone?: string;
    price_level?: string;
    wheelchair_accessible_entrance?: boolean | null;
    editorial_summary?: string;
    google_maps_uri?: string;
    business_status?: string;
}

export interface AutocompleteSuggestion {
    google_place_id: string;
    text: string;
    main_text: string;
    secondary_text?: string;
    types: string[];
    distance_m?: number;
}

export interface ComputedRoute {
    encoded_polyline: string;
    distance_m: number;
    duration_s: number;
    legs: { distance_m: number; duration_s: number }[];
    description?: string;
    warnings?: string[];
}

export interface RouteMatrixElement {
    origin_index: number;
    destination_index: number;
    duration_s: number | null;
    distance_m: number | null;
}

export type GoogleTravelMode = 'WALK' | 'BICYCLE' | 'DRIVE';
