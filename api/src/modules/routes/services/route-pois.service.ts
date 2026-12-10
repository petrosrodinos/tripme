import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'crypto';
import type { PlaceCategory } from 'generated/prisma';
import { Integrations } from '@/core/observability/observability.constants';
import { GooglePlacesService } from '@/integrations/google/places/google-places.service';
import { PlacesFieldMasks } from '@/integrations/google/config/google.config';
import type { GooglePlace } from '@/integrations/google/interfaces/google.interfaces';
import { CATEGORIES, isIndoor, SIGHT_CATEGORY_IDS } from '@/shared/config/categories/categories.config';
import { Limits } from '@/shared/config/limits/limits.config';
import { normalizeLanguage } from '@/shared/config/languages/languages.config';
import { CacheService } from '@/shared/services/cache/cache.service';
import { decodePolyline, polylineLengthMeters, projectOntoPolyline, samplePolyline, type LatLng } from '@/shared/utils/geo/geo.utils';
import { checkVisit, VisitStatuses } from '@/shared/utils/time/opening-hours.utils';
import { mergeSources } from '@/modules/places/utils/place-merge.utils';
import { NearbyService } from '@/modules/places/services/nearby.service';
import { PlaceStoreService } from '@/modules/places/services/place-store.service';
import { PhotoUrlService } from '@/modules/places/services/photo-url.service';
import type { StoredPoi } from '@/modules/places/interfaces/places.interface';
import type { WikiGeoResult } from '@/integrations/wikimedia/interfaces/wikimedia.interfaces';
import type { RoutePoisDto, TravelModeType } from '../dto/route.dto';

/** Average speeds used for detour estimates (m/s). */
const SPEED: Record<TravelModeType, number> = { WALK: 1.3, BICYCLE: 4.2, DRIVE: 11 };

@Injectable()
export class RoutePoisService {
    private readonly logger = new Logger(RoutePoisService.name);

    constructor(
        private readonly google: GooglePlacesService,
        private readonly nearby: NearbyService,
        private readonly store: PlaceStoreService,
        private readonly cache: CacheService,
        private readonly photoUrls: PhotoUrlService,
    ) {}

    /**
     * POIs along a route (§3.7): Places Text Search with searchAlongRouteParameters per category, plus
     * Wikipedia GeoSearch at sampled points, merged/deduplicated and placed on the route in order.
     */
    async pois(dto: RoutePoisDto) {
        const language = normalizeLanguage(dto.lang);
        const corridor = dto.corridor_m ?? Limits.routes.corridorDefaults[dto.mode];
        const categories = (dto.categories?.length ? dto.categories : SIGHT_CATEGORY_IDS) as PlaceCategory[];
        const line = decodePolyline(dto.polyline);
        const lengthM = polylineLengthMeters(line);
        const hash = createHash('sha1').update(dto.polyline).digest('hex').slice(0, 16);
        const key = `route-pois:${hash}:${corridor}:${[...categories].sort().join(',')}:${language}`;

        const area = await this.cache.wrap(key, Limits.nearby.cacheTtlMs, () => this.fetch(dto.polyline, line, lengthM, corridor, categories, language));
        const departure = dto.departure_at ? new Date(dto.departure_at) : new Date();
        const hours = new Map(area.hours);

        const items = area.pois
            .map((p) => ({ p, proj: projectOntoPolyline({ lat: p.lat, lng: p.lng }, line) }))
            .filter(({ proj }) => proj.offsetM <= corridor)
            .sort((a, b) => a.proj.alongM - b.proj.alongM)
            .slice(0, 150)
            .map(({ p, proj }, i) => {
                const passAt = dto.duration_s && lengthM ? new Date(departure.getTime() + (proj.alongM / lengthM) * dto.duration_s * 1000) : null;
                const h = hours.get(p.id);
                const check = passAt && h?.hours ? checkVisit(h.hours, passAt, new Date(passAt.getTime() + 60_000), h.utc_offset_minutes) : null;
                return {
                    order: i + 1,
                    id: p.id,
                    name: p.name,
                    category: p.category,
                    lat: p.lat,
                    lng: p.lng,
                    rating: p.rating,
                    rating_count: p.rating_count,
                    sources: p.sources,
                    wikipedia_only: !p.google_place_id,
                    indoor: isIndoor(p.category),
                    thumbnail_url: this.photoUrls.thumbnailUrl(p.id, p.thumbnail),
                    along_m: Math.round(proj.alongM),
                    offset_m: Math.round(proj.offsetM),
                    detour_minutes: Math.max(1, Math.round((2 * proj.offsetM) / SPEED[dto.mode] / 60)),
                    pass_at: passAt?.toISOString() ?? null,
                    closed_when_passing: check ? check.status === VisitStatuses.CLOSED || check.status === VisitStatuses.NOT_OPEN_YET : null,
                };
            });
        return { data: items, meta: { corridor_m: corridor, categories, length_m: Math.round(lengthM), degraded: area.degraded, total: items.length } };
    }

    private async fetch(polyline: string, line: LatLng[], lengthM: number, corridor: number, categories: PlaceCategory[], language: string) {
        const degraded: string[] = [];
        const googleTask = Promise.all(
            categories
                .filter((c) => c !== 'OTHER')
                .map((c) => this.google.textSearch({ query: CATEGORIES[c as keyof typeof CATEGORIES].routeQuery, language, polyline, maxResults: 20, fieldMask: PlacesFieldMasks.nearbyList })),
        )
            .then((l) => l.flat())
            .catch((e) => {
                degraded.push(Integrations.GOOGLE_PLACES);
                this.logger.warn(`Route text search failed: ${(e as Error).message}`);
                return [] as GooglePlace[];
            });
        const samples = samplePolyline(line, Math.max(corridor * 2, lengthM / 10, 400), 12);
        const radius = Math.min(10000, Math.max(corridor, 300));
        const wikiTask = Promise.all(samples.map((s) => this.nearby.wikiAround(s, radius, language).catch(() => [] as WikiGeoResult[])))
            .then((l) => l.flat())
            .catch(() => {
                degraded.push(Integrations.WIKIPEDIA);
                return [] as WikiGeoResult[];
            });
        const [google, wiki] = await Promise.all([googleTask, wikiTask]);
        const candidates = mergeSources(google, wiki).filter((c) => categories.includes(c.category));
        const pois: StoredPoi[] = await this.store.persist(candidates);
        const hours: [string, { hours: StoredPoi['hours']; utc_offset_minutes: number | null }][] = pois
            .filter((p) => p.hours)
            .map((p) => [p.id, { hours: p.hours, utc_offset_minutes: p.utc_offset_minutes }]);
        return { pois, hours, degraded };
    }
}
