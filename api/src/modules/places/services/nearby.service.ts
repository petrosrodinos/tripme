import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { PlaceCategory } from 'generated/prisma';
import { IntegrationCallService } from '@/core/observability/integration-call.service';
import { Integrations, UsageMetrics } from '@/core/observability/observability.constants';
import { UsageService } from '@/core/observability/usage.service';
import { GooglePlacesService } from '@/integrations/google/places/google-places.service';
import type { GooglePlace } from '@/integrations/google/interfaces/google.interfaces';
import { WikipediaService } from '@/integrations/wikimedia/services/wikipedia.service';
import type { WikiGeoResult } from '@/integrations/wikimedia/interfaces/wikimedia.interfaces';
import { CATEGORIES, isIndoor, SIGHT_CATEGORY_IDS } from '@/shared/config/categories/categories.config';
import { Limits } from '@/shared/config/limits/limits.config';
import { CacheService } from '@/shared/services/cache/cache.service';
import { bearingDegrees, coarse, gridCenter, gridKey, haversineMeters, type LatLng } from '@/shared/utils/geo/geo.utils';
import { hasHours, openStateAt } from '@/shared/utils/time/opening-hours.utils';
import { mergeSources } from '../utils/place-merge.utils';
import type { NearbyResponse, PoiListItem, StoredPoi } from '../interfaces/places.interface';
import { PlaceStoreService } from './place-store.service';
import { PlaceEvents } from '../places.events';
import { PhotoUrlService } from './photo-url.service';

export type NearbySort = 'recommended' | 'nearest' | 'top_rated';

export interface NearbyQuery {
    center: LatLng;
    radiusM: number;
    categories: PlaceCategory[];
    sort: NearbySort;
    language: string;
    boostIndoor?: boolean;
    limit?: number;
    cursor?: number;
    prewarm?: boolean;
}

interface AreaResult {
    pois: StoredPoi[];
    degraded: string[];
}

@Injectable()
export class NearbyService {
    private readonly logger = new Logger(NearbyService.name);

    constructor(
        private readonly google: GooglePlacesService,
        private readonly wikipedia: WikipediaService,
        private readonly store: PlaceStoreService,
        private readonly cache: CacheService,
        private readonly calls: IntegrationCallService,
        private readonly usage: UsageService,
        private readonly events: EventEmitter2,
        private readonly photoUrls: PhotoUrlService,
    ) {}

    /**
     * Merged, deduplicated POIs around a point (§3.3). Area results are cached per ≈500 m grid cell +
     * radius + categories + language (§4.3) and shared by all users; distances, open state and ranking
     * are computed per request from the exact position.
     */
    async nearby(q: NearbyQuery): Promise<NearbyResponse> {
        const categories = [...new Set(q.categories.length ? q.categories : SIGHT_CATEGORY_IDS)].sort() as PlaceCategory[];
        const cell = gridKey(q.center, Limits.nearby.gridCellMeters);
        const areaKey = `nearby:${cell}:${q.radiusM}:${categories.join(',')}:${q.language}`;
        this.usage.increment(UsageMetrics.NEARBY_REQUESTS);
        let cached = true;
        const area = await this.cache.wrap<AreaResult>(
            areaKey,
            Limits.nearby.cacheTtlMs,
            async () => {
                cached = false;
                return this.fetchArea(gridCenter(q.center, Limits.nearby.gridCellMeters), q.radiusM, categories, q.language);
            },
            () => {
                this.usage.increment(UsageMetrics.NEARBY_CACHE_HIT);
                this.calls.recordCacheHit('NEARBY');
            },
        );
        // Don't keep a degraded result cached for the full TTL.
        if (!cached && area.degraded.length) setTimeout(() => void this.cache.delete(areaKey), 60_000);

        const now = new Date();
        const items: PoiListItem[] = area.pois.map((p) => this.toListItem(p, q.center, now)).filter((p) => p.distance_m <= q.radiusM * 1.05);
        this.rank(items, q.sort, q.radiusM, !!q.boostIndoor);

        const limit = Math.min(200, q.limit ?? 100);
        const offset = q.cursor ?? 0;
        const page = items.slice(offset, offset + limit);

        if (q.prewarm !== false && !cached && page.length) {
            const top = [...items]
                .sort((a, b) => b.notability - a.notability)
                .slice(0, Limits.nearby.prewarmTopN)
                .map((p) => p.id);
            this.events.emit(PlaceEvents.SUMMARY_PREWARM_REQUESTED, { placeIds: top, language: q.language });
        }
        this.logger.log(`nearby area=${coarse(q.center)} r=${q.radiusM} cats=${categories.length} results=${items.length} cached=${cached}`);

        return {
            data: page,
            meta: {
                center: q.center,
                radius_m: q.radiusM,
                categories,
                sort: q.sort,
                degraded: area.degraded,
                cached,
                generated_at: now.toISOString(),
                total: items.length,
                next_cursor: offset + limit < items.length ? String(offset + limit) : null,
            },
        };
    }

    /** Fetches and merges Google + Wikipedia results for an area, then persists them. */
    async fetchArea(center: LatLng, radiusM: number, categories: PlaceCategory[], language: string): Promise<AreaResult> {
        const degraded: string[] = [];
        const googleCats = categories.filter((c) => c !== 'OTHER');

        const googlePromise = Promise.all(
            googleCats.map((cat) =>
                this.cache.wrap<GooglePlace[]>(`g:nearby:${gridKey(center, 100)}:${radiusM}:${cat}:${language}`, Limits.nearby.cacheTtlMs, () =>
                    this.google.nearby({ center, radiusM, types: CATEGORIES[cat as keyof typeof CATEGORIES].googleTypes, language, maxResults: Limits.nearby.maxGoogleResultsPerCategory }),
                ),
            ),
        )
            .then((lists) => lists.flat())
            .catch((e) => {
                degraded.push(Integrations.GOOGLE_PLACES);
                this.logger.warn(`Google nearby failed, continuing with Wikipedia only: ${(e as Error).message}`);
                return [] as GooglePlace[];
            });

        const wikiPromise = this.wikiAround(center, radiusM, language).catch((e) => {
            degraded.push(Integrations.WIKIPEDIA);
            this.logger.warn(`Wikipedia geosearch failed, continuing with Google only: ${(e as Error).message}`);
            return [] as WikiGeoResult[];
        });

        const [google, wiki] = await Promise.all([googlePromise, wikiPromise]);
        const known = await this.store.knownLinks(center, radiusM).catch(() => []);
        const candidates = mergeSources(google, wiki, known).filter((c) => categories.includes(c.category) && haversineMeters(center, c.location) <= radiusM + Limits.nearby.gridCellMeters);
        const pois = await this.store.persist(candidates);
        return { pois, degraded };
    }

    /** Wikipedia geosearch in the user's language plus English (deduplicated by Wikidata id). */
    async wikiAround(center: LatLng, radiusM: number, language: string): Promise<WikiGeoResult[]> {
        const radius = Math.min(10000, radiusM);
        const langs = language === 'en' ? ['en'] : [language, 'en'];
        const lists = await Promise.all(
            langs.map((lang) =>
                this.cache
                    .wrap<WikiGeoResult[]>(`w:geo:${gridKey(center, 100)}:${radius}:${lang}`, Limits.nearby.cacheTtlMs, () =>
                        this.wikipedia.geosearch(center, radius, lang, Limits.nearby.maxWikipediaResults),
                    )
                    .catch((e) => {
                        if (lang === language) throw e;
                        return [] as WikiGeoResult[];
                    }),
            ),
        );
        const seen = new Set<string>();
        const out: WikiGeoResult[] = [];
        for (const r of lists.flat()) {
            const key = r.wikidata_id ?? `${r.lang}:${r.title}`;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push(r);
        }
        return out;
    }

    toListItem(p: StoredPoi, from: LatLng, now: Date): PoiListItem {
        const { hours, ...rest } = p;
        const location = { lat: p.lat, lng: p.lng };
        return {
            ...rest,
            distance_m: Math.round(haversineMeters(from, location)),
            bearing: Math.round(bearingDegrees(from, location)),
            open_state: openStateAt(hours, now, p.utc_offset_minutes),
            hours_known: hasHours(hours),
            indoor: isIndoor(p.category),
            wikipedia_only: !p.google_place_id,
            score: 0,
            thumbnail_url: this.photoUrls.thumbnailUrl(p.id, p.thumbnail),
        };
    }

    /** "Recommended" blends notability and distance, boosting indoor places when rain is likely (§3.10). */
    rank(items: PoiListItem[], sort: NearbySort, radiusM: number, boostIndoor: boolean) {
        for (const i of items) {
            i.score = Math.round((i.notability - 2.2 * (i.distance_m / Math.max(radiusM, 1)) + (boostIndoor && i.indoor ? 1.2 : 0)) * 100) / 100;
        }
        if (sort === 'nearest') items.sort((a, b) => a.distance_m - b.distance_m);
        else if (sort === 'top_rated') items.sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || (b.rating_count ?? 0) - (a.rating_count ?? 0) || a.distance_m - b.distance_m);
        else items.sort((a, b) => b.score - a.score);
    }
}
