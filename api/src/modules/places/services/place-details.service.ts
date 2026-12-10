import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { isIndoor, defaultVisitMinutes } from '@/shared/config/categories/categories.config';
import { normalizeLanguage } from '@/shared/config/languages/languages.config';
import { haversineMeters, type LatLng } from '@/shared/utils/geo/geo.utils';
import { domainOf } from '@/shared/utils/text/text-similarity.utils';
import { openStateAt } from '@/shared/utils/time/opening-hours.utils';
import { PlaceSourcesService } from './place-sources.service';
import { PlaceStoreService } from './place-store.service';
import { PhotoUrlService } from './photo-url.service';

@Injectable()
export class PlaceDetailsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly store: PlaceStoreService,
        private readonly sources: PlaceSourcesService,
        private readonly photoUrls: PhotoUrlService,
    ) {}

    /** Place details merged from all sources, with provenance, freshness and the user's own state. */
    async details(placeId: string, userId: string, rawLang: string, from?: LatLng) {
        const language = normalizeLanguage(rawLang);
        const place = await this.store.getOrThrow(placeId);
        const [bundle, userState] = await Promise.all([this.sources.ensure(place, language), this.userState(userId, placeId)]);
        const refreshed = await this.prisma.place.findUnique({ where: { id: placeId } });
        const p = refreshed ?? place;
        const g = bundle.google?.data;
        const w = bundle.wikipedia?.data;
        const f = bundle.wikidata?.data;
        const now = new Date();

        const photos = [
            ...(g?.photos ?? []).slice(0, 10).map((ph) => {
                const ref = ph.name.split('/photos/')[1];
                return {
                    source: 'google' as const,
                    url: this.photoUrls.googlePhotoPath(p.id, ref, 1200),
                    thumbnail_url: this.photoUrls.googlePhotoPath(p.id, ref, 400),
                    width: ph.width,
                    height: ph.height,
                    attributions: ph.attributions,
                };
            }),
            ...(w?.image_url || w?.thumbnail_url
                ? [{ source: 'wikipedia' as const, url: w.image_url ?? w.thumbnail_url, thumbnail_url: w.thumbnail_url, attributions: [{ name: 'Wikimedia Commons', uri: w.url }] }]
                : []),
        ];

        const sourceLinks = [
            ...(w ? [{ type: 'WIKIPEDIA', label: 'Wikipedia', url: w.url, license: 'CC BY-SA' }] : []),
            ...(g?.google_maps_uri ? [{ type: 'GOOGLE_PLACES', label: 'Google Maps', url: g.google_maps_uri }] : []),
            ...(f ? [{ type: 'WIKIDATA', label: 'Wikidata', url: f.url }] : []),
        ];

        const website = g?.website ?? f?.official_website;
        return {
            id: p.id,
            name: g?.name || p.name,
            category: p.primary_category,
            lat: p.lat,
            lng: p.lng,
            distance_m: from ? Math.round(haversineMeters(from, { lat: p.lat, lng: p.lng })) : null,
            google_place_id: p.google_place_id,
            wikidata_id: p.wikidata_id,
            sources: p.source_flags,
            wikipedia_only: !p.google_place_id,
            indoor: isIndoor(p.primary_category),
            default_visit_minutes: defaultVisitMinutes(p.primary_category),
            address: g?.address ?? null,
            short_address: g?.short_address ?? null,
            hours: g?.hours ? { weekday_text: g.hours.weekday_text ?? [], utc_offset_minutes: g.utc_offset_minutes ?? null } : null,
            open_state: openStateAt(g?.hours, now, g?.utc_offset_minutes),
            utc_offset_minutes: g?.utc_offset_minutes ?? null,
            rating: g?.rating ?? null,
            rating_count: g?.rating_count ?? null,
            website: website ?? null,
            website_domain: website ? domainOf(website) : null,
            phone: g?.phone ?? null,
            price_level: g?.price_level ?? null,
            wheelchair_accessible_entrance: g?.wheelchair_accessible_entrance ?? null,
            editorial_summary: g?.editorial_summary ?? null,
            google_maps_uri: g?.google_maps_uri ?? null,
            business_status: g?.business_status ?? null,
            photos,
            wikipedia: w ? { title: w.title, lang: w.lang, url: w.url, description: w.description ?? null } : null,
            facts: f
                ? {
                      inception: f.inception ?? null,
                      architects: f.architects,
                      heritage: f.heritage,
                      height_m: f.height_m ?? null,
                      instance_of: f.instance_of,
                      is_unesco: f.heritage.some((h) => /unesco|world heritage/i.test(h)),
                  }
                : null,
            source_links: sourceLinks,
            freshness: {
                google_fetched_at: bundle.google?.fetched_at ?? null,
                wikipedia_fetched_at: bundle.wikipedia?.fetched_at ?? null,
                wikidata_fetched_at: bundle.wikidata?.fetched_at ?? null,
                failed_sources: bundle.failed,
            },
            user_state: userState,
        };
    }

    async userState(userId: string, placeId: string) {
        const [up, items, conversation, photoCount] = await Promise.all([
            this.prisma.userPlace.findUnique({ where: { user_uuid_place_uuid: { user_uuid: userId, place_uuid: placeId } } }),
            this.prisma.placeListItem.findMany({ where: { place_uuid: placeId, list: { user_uuid: userId } }, select: { list_uuid: true, list: { select: { is_default: true } } } }),
            this.prisma.placeConversation.findFirst({
                where: { user_uuid: userId, place_uuid: placeId },
                orderBy: { last_message_at: 'desc' },
                select: { id: true, message_count: true, last_message_at: true, title: true },
            }),
            this.prisma.journalPhoto.count({ where: { user_uuid: userId, place_uuid: placeId } }),
        ]);
        return {
            note: up?.note ?? null,
            visited: up?.visited ?? false,
            visited_at: up?.visited_at ?? null,
            list_ids: items.map((i) => i.list_uuid),
            is_favorite: items.some((i) => i.list.is_default),
            latest_conversation: conversation,
            photo_count: photoCount,
        };
    }
}
