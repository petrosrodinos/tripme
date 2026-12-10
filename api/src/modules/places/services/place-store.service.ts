import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Prisma, type Place, type PlaceSource } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { CacheService } from '@/shared/services/cache/cache.service';
import { Limits } from '@/shared/config/limits/limits.config';
import { bboxWhere, boundingBox, haversineMeters, type LatLng } from '@/shared/utils/geo/geo.utils';
import type { NormalizedHours } from '@/shared/utils/time/opening-hours.utils';
import type { GooglePlace } from '@/integrations/google/interfaces/google.interfaces';
import { notabilityScore, type KnownLink } from '../utils/place-merge.utils';
import type { PlaceThumbnail, PoiCandidate, StoredPoi } from '../interfaces/places.interface';

const HOURS_TTL_MS = Limits.google.detailsTtlMs;

export const hoursCacheKey = (googlePlaceId: string) => `hours:${googlePlaceId}`;

export interface CachedHours {
    hours: NormalizedHours | null;
    utc_offset_minutes: number | null;
}

/**
 * Persists merged POIs as normalized `Place` rows (one per real-world place) and maps rows to the
 * cached/list shape. Google content is only kept inside the caching windows of §4.2.
 */
@Injectable()
export class PlaceStoreService {
    private readonly logger = new Logger(PlaceStoreService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly cache: CacheService,
    ) {}

    async getOrThrow(id: string): Promise<Place> {
        const place = await this.prisma.place.findUnique({ where: { id } });
        if (!place) throw new NotFoundException({ message: 'Place not found', code: 'place_not_found' });
        return place;
    }

    /** Stored Google ↔ Wikipedia links for places in an area, so matches aren't recomputed (§4.1). */
    async knownLinks(center: LatLng, radiusM: number): Promise<KnownLink[]> {
        const rows = await this.prisma.place.findMany({
            where: { ...bboxWhere(boundingBox(center, radiusM + 300)), google_place_id: { not: null }, OR: [{ wikidata_id: { not: null } }, { wikipedia_title: { not: null } }] },
            select: { google_place_id: true, wikidata_id: true, wikipedia_title: true, wikipedia_lang: true },
            take: 2000,
        });
        return rows.map((r) => ({
            google_place_id: r.google_place_id!,
            wikidata_id: r.wikidata_id,
            wikipedia_key: r.wikipedia_title ? `${r.wikipedia_lang}:${r.wikipedia_title}` : null,
        }));
    }

    /** Places stored near a point (bbox in Prisma + exact Haversine in code). */
    async findNear(center: LatLng, radiusM: number, take = 500): Promise<(Place & { distance_m: number })[]> {
        const rows = await this.prisma.place.findMany({ where: bboxWhere(boundingBox(center, radiusM)), take: take * 2 });
        return rows
            .map((r) => ({ ...r, distance_m: haversineMeters(center, { lat: r.lat, lng: r.lng }) }))
            .filter((r) => r.distance_m <= radiusM)
            .sort((a, b) => a.distance_m - b.distance_m)
            .slice(0, take);
    }

    /**
     * Upserts candidates and returns them as stored POIs, in the same order. New places are inserted
     * in one batch; existing rows are only updated when something changed or the Google window is
     * close to expiring, so a warm area costs one read.
     */
    async persist(candidates: PoiCandidate[]): Promise<StoredPoi[]> {
        if (!candidates.length) return [];
        const existing = await this.findExisting(candidates);
        const googleUntil = new Date(Date.now() + Limits.google.detailsTtlMs);
        const refreshBefore = Date.now() + Limits.google.detailsTtlMs / 2;

        type Planned = { c: PoiCandidate; row?: Place; data: Prisma.PlaceCreateManyInput; update?: Prisma.PlaceUpdateInput };
        const planned: Planned[] = [];
        const claimed = new Set<string>();

        for (const c of candidates) {
            const g = c.google;
            const w = c.wiki;
            const googleRow = g ? existing.byGid.get(g.google_place_id) : undefined;
            const wikiRow = w ? ((w.wikidata_id ? existing.byWd.get(w.wikidata_id) : undefined) ?? existing.byTitle.get(`${w.lang}:${w.title}`)) : undefined;
            const row = googleRow ?? wikiRow;
            // Both exist as different rows (e.g. a Wikipedia-only place later found on Google): keep them
            // separate to avoid moving user data, but don't claim the wiki identifiers twice.
            const conflict = !!googleRow && !!wikiRow && googleRow.id !== wikiRow.id;
            const key = g?.google_place_id ?? w?.wikidata_id ?? `${w?.lang}:${w?.title}`;
            if (claimed.has(key)) continue;
            claimed.add(key);

            const sources: PlaceSource[] = [];
            if (g) sources.push('GOOGLE_PLACES');
            if (w) sources.push('WIKIPEDIA');
            if (w?.wikidata_id) sources.push('WIKIDATA');
            const thumbnailRef = g?.photos?.[0]?.name?.split('/photos/')[1] ?? null;
            const wikiFields =
                w && !conflict
                    ? { wikipedia_title: w.title, wikipedia_lang: w.lang, ...(w.wikidata_id ? { wikidata_id: w.wikidata_id } : {}), ...(w.thumbnail_url ? { thumbnail_url: w.thumbnail_url } : {}) }
                    : {};
            const googleFields = g
                ? {
                      google_place_id: g.google_place_id,
                      google_types: g.types.slice(0, 15),
                      rating: g.rating ?? null,
                      rating_count: g.rating_count ?? null,
                      thumbnail_ref: thumbnailRef,
                      google_cached_until: googleUntil,
                  }
                : {};
            const notability = notabilityScore({
                hasWikipedia: !!(w || row?.wikipedia_title),
                hasWikidata: !!(w?.wikidata_id || row?.wikidata_id),
                rating: g?.rating ?? row?.rating,
                ratingCount: g?.rating_count ?? row?.rating_count,
            });
            const sourceFlags = [...new Set([...(row?.source_flags ?? []), ...sources])];
            const data: Prisma.PlaceCreateManyInput = {
                name: c.name,
                primary_category: c.category,
                lat: c.location.lat,
                lng: c.location.lng,
                ...googleFields,
                ...wikiFields,
                notability_score: notability,
                source_flags: sourceFlags,
            };
            if (!row) {
                planned.push({ c, data });
                continue;
            }
            const needsGoogle = !!g && (!row.google_cached_until || row.google_cached_until.getTime() < refreshBefore);
            const newWiki = !!w && !conflict && (!row.wikipedia_title || (w.wikidata_id && !row.wikidata_id));
            const newSources = sourceFlags.length !== row.source_flags.length;
            if (!needsGoogle && !newWiki && !newSources) {
                planned.push({ c, row, data });
                continue;
            }
            // Google names win over Wikipedia titles.
            const keep = !g && row.google_place_id ? { name: row.name, primary_category: row.primary_category, lat: row.lat, lng: row.lng } : {};
            planned.push({ c, row, data, update: { ...data, ...keep } as Prisma.PlaceUpdateInput });
        }

        const toCreate = planned.filter((p) => !p.row);
        if (toCreate.length) {
            await this.prisma.place.createMany({ data: toCreate.map((p) => p.data), skipDuplicates: true });
            const created = await this.findExisting(toCreate.map((p) => p.c));
            for (const p of toCreate) {
                const g = p.c.google;
                const w = p.c.wiki;
                p.row =
                    (g && created.byGid.get(g.google_place_id)) || (w?.wikidata_id && created.byWd.get(w.wikidata_id)) || (w ? created.byTitle.get(`${w.lang}:${w.title}`) : undefined) || undefined;
            }
        }
        const toUpdate = planned.filter((p) => p.update && p.row);
        for (let i = 0; i < toUpdate.length; i += 10) {
            await Promise.all(
                toUpdate.slice(i, i + 10).map(async (p) => {
                    try {
                        p.row = await this.prisma.place.update({ where: { id: p.row!.id }, data: p.update! });
                    } catch (e) {
                        this.logger.warn(`Failed to update place "${p.c.name}": ${(e as Error).message}`);
                    }
                }),
            );
        }

        const out: StoredPoi[] = [];
        for (const p of planned) {
            if (!p.row) continue;
            const g = p.c.google;
            if (g?.google_place_id) {
                await this.cache.set<CachedHours>(hoursCacheKey(g.google_place_id), { hours: g.hours ?? null, utc_offset_minutes: g.utc_offset_minutes ?? null }, HOURS_TTL_MS);
            }
            out.push(this.toStored(p.row, { google: g, wiki: p.c.wiki }));
        }
        return out;
    }

    private async findExisting(candidates: PoiCandidate[]) {
        const gids = candidates.map((c) => c.google?.google_place_id).filter(Boolean) as string[];
        const wdids = candidates.map((c) => c.wiki?.wikidata_id).filter(Boolean) as string[];
        const titles = candidates.filter((c) => c.wiki && !c.wiki.wikidata_id).map((c) => ({ wikipedia_lang: c.wiki!.lang, wikipedia_title: c.wiki!.title }));
        const or: Prisma.PlaceWhereInput[] = [...(gids.length ? [{ google_place_id: { in: gids } }] : []), ...(wdids.length ? [{ wikidata_id: { in: wdids } }] : []), ...titles];
        const rows = or.length ? await this.prisma.place.findMany({ where: { OR: or } }) : [];
        return {
            byGid: new Map(rows.filter((p) => p.google_place_id).map((p) => [p.google_place_id!, p])),
            byWd: new Map(rows.filter((p) => p.wikidata_id).map((p) => [p.wikidata_id!, p])),
            byTitle: new Map(rows.filter((p) => p.wikipedia_title).map((p) => [`${p.wikipedia_lang}:${p.wikipedia_title}`, p])),
        };
    }

    toThumbnail(row: Pick<Place, 'thumbnail_ref' | 'thumbnail_url' | 'google_cached_until'>): PlaceThumbnail {
        const googleValid = row.google_cached_until && row.google_cached_until > new Date();
        if (row.thumbnail_ref && googleValid) return { kind: 'google', ref: row.thumbnail_ref };
        if (row.thumbnail_url) return { kind: 'url', url: row.thumbnail_url };
        return null;
    }

    toStored(row: Place, extra: { google?: GooglePlace; wiki?: { description?: string } } = {}): StoredPoi {
        const googleValid = !!row.google_cached_until && row.google_cached_until > new Date();
        return {
            id: row.id,
            name: row.name,
            category: row.primary_category,
            lat: row.lat,
            lng: row.lng,
            google_place_id: row.google_place_id,
            wikipedia: row.wikipedia_title ? { title: row.wikipedia_title, lang: row.wikipedia_lang ?? 'en' } : null,
            wikidata_id: row.wikidata_id,
            sources: row.source_flags,
            rating: googleValid ? row.rating : null,
            rating_count: googleValid ? row.rating_count : null,
            thumbnail: this.toThumbnail(row),
            hours: extra.google?.hours ?? null,
            utc_offset_minutes: extra.google?.utc_offset_minutes ?? null,
            notability: row.notability_score,
            short_address: extra.google?.short_address ?? null,
            description: extra.wiki?.description ?? null,
        };
    }

    /** Removes Google content past its caching window (§4.2); `place_id` itself may be kept. */
    @Cron(CronExpression.EVERY_HOUR)
    async expireGoogleContent() {
        const now = new Date();
        const res = await this.prisma.place.updateMany({
            where: { google_cached_until: { lt: now }, OR: [{ rating: { not: null } }, { thumbnail_ref: { not: null } }] },
            data: { rating: null, rating_count: null, thumbnail_ref: null },
        });
        const snaps = await this.prisma.placeSourceSnapshot.deleteMany({ where: { expires_at: { lt: now } } });
        if (res.count || snaps.count) this.logger.log(`Expired Google content on ${res.count} place(s); purged ${snaps.count} snapshot(s)`);
    }
}
