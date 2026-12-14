import { Injectable, NotFoundException } from '@nestjs/common';
import { GooglePlacesService } from '@/integrations/google/places/google-places.service';
import { PlacesFieldMasks } from '@/integrations/google/config/google.config';
import { countryLanguage } from '@/shared/config/countries/country-languages.config';
import type { GooglePlace } from '@/integrations/google/interfaces/google.interfaces';
import { categoryFromGoogleTypes } from '@/shared/config/categories/categories.config';
import { Limits } from '@/shared/config/limits/limits.config';
import { normalizeLanguage } from '@/shared/config/languages/languages.config';
import { CacheService } from '@/shared/services/cache/cache.service';
import { gridKey, haversineMeters, type LatLng } from '@/shared/utils/geo/geo.utils';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { PlaceStoreService } from './place-store.service';
import { PhotoUrlService } from './photo-url.service';

@Injectable()
export class PlaceSearchService {
    constructor(
        private readonly google: GooglePlacesService,
        private readonly store: PlaceStoreService,
        private readonly cache: CacheService,
        private readonly prisma: PrismaService,
        private readonly photoUrls: PhotoUrlService,
    ) {}

    /** Text search biased to the current map area (§3.14). Results are persisted so they get internal ids. */
    async search(query: string, rawLang: string, near?: LatLng) {
        const language = normalizeLanguage(rawLang);
        const key = `search:${query.toLowerCase().trim()}:${language}:${near ? gridKey(near, 2000) : 'global'}`;
        const results = await this.cache.wrap<GooglePlace[]>(key, 10 * 60_000, () =>
            this.google.textSearch({ query, language, bias: near ? { center: near, radiusM: 20000 } : undefined, maxResults: 10 }),
        );
        const stored = await this.store.persist(results.map((g) => ({ name: g.name, location: g.location, category: categoryFromGoogleTypes(g.primary_type, g.types), google: g })));
        return {
            data: stored.map((s, i) => ({
                id: s.id,
                name: s.name,
                category: s.category,
                lat: s.lat,
                lng: s.lng,
                address: results[i]?.short_address ?? results[i]?.address ?? null,
                distance_m: near ? Math.round(haversineMeters(near, { lat: s.lat, lng: s.lng })) : null,
                thumbnail_url: this.photoUrls.thumbnailUrl(s.id, s.thumbnail),
                is_sight: s.category !== 'OTHER' && s.category !== 'FOOD',
            })),
        };
    }

    async autocomplete(input: string, rawLang: string, sessionToken?: string, near?: LatLng) {
        const language = normalizeLanguage(rawLang);
        const key = `ac:${input.toLowerCase().trim()}:${language}:${near ? gridKey(near, 5000) : 'global'}`;
        const data = await this.cache.wrap(key, 5 * 60_000, () => this.google.autocomplete({ input, sessionToken, language, bias: near, origin: near }));
        return { data };
    }

    /**
     * Resolves an autocomplete selection (Google place id) to an internal place. Fetches Google details
     * only when we don't already know the place.
     */
    async resolveGooglePlace(googlePlaceId: string, rawLang: string) {
        const language = normalizeLanguage(rawLang);
        const existing = await this.prisma.place.findUnique({ where: { google_place_id: googlePlaceId } });
        if (existing && existing.google_cached_until && existing.google_cached_until.getTime() > Date.now() - Limits.google.coordinatesTtlMs + Limits.google.detailsTtlMs) {
            return { id: existing.id, name: existing.name, lat: existing.lat, lng: existing.lng, category: existing.primary_category, google_place_id: googlePlaceId };
        }
        const g = await this.google.details(googlePlaceId, language);
        if (!g) throw new NotFoundException('Place not found');
        const [stored] = await this.store.persist([{ name: g.name, location: g.location, category: categoryFromGoogleTypes(g.primary_type, g.types), google: g }]);
        return { id: stored.id, name: stored.name, lat: stored.lat, lng: stored.lng, category: stored.category, google_place_id: googlePlaceId };
    }

    /**
     * A place picked in a form (itinerary entry, partner place): its name, postal address and coordinates, and
     * with `local` its address in the country's own language (hotel card for a taxi driver). Agencies store
     * these as their own trip data. One small Google details call per language, cached.
     */
    async lookupAddress(googlePlaceId: string, rawLang: string, local: boolean) {
        const language = normalizeLanguage(rawLang);
        const fetch = (lang: string) => this.cache.wrap(`addr:${googlePlaceId}:${lang}`, Limits.google.detailsTtlMs, () => this.google.details(googlePlaceId, lang, PlacesFieldMasks.address));
        const g = await fetch(language);
        if (!g) throw new NotFoundException('Place not found');
        let localAddress: string | null = null;
        if (local) {
            const own = countryLanguage(g.country_code);
            if (own === language) localAddress = g.address ?? null;
            else if (own) localAddress = (await fetch(own).catch(() => null))?.address ?? null;
        }
        return {
            google_place_id: googlePlaceId,
            name: g.name,
            address: g.address ?? g.short_address ?? null,
            lat: g.location.lat,
            lng: g.location.lng,
            country_code: g.country_code ?? null,
            local_address: localAddress,
        };
    }
}
