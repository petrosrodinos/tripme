import type { LatLng } from '@/shared/utils/geo/geo.utils';

export interface WikiGeoResult {
    title: string;
    lang: string;
    page_id: number;
    location: LatLng;
    description?: string;
    wikidata_id?: string;
    thumbnail_url?: string;
}

export interface WikiSummary {
    title: string;
    lang: string;
    extract: string;
    description?: string;
    url: string;
    thumbnail_url?: string;
    image_url?: string;
    wikidata_id?: string;
    location?: LatLng;
}

export interface WikidataFacts {
    wikidata_id: string;
    label?: string;
    description?: string;
    inception?: string; // human readable, e.g. "1878", "5th century BC"
    architects: string[];
    heritage: string[];
    height_m?: number;
    official_website?: string;
    instance_of: string[];
    instance_of_ids: string[];
    sitelinks_count: number;
    wikipedia_titles: Record<string, string>;
    location?: LatLng;
    url: string;
}
