import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import type { OfflinePack, Place, PlaceCategory, Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { JobsService } from '@/core/jobs/jobs.service';
import { JobPriorities, JobTypes } from '@/core/jobs/jobs.constants';
import { UsageService } from '@/core/observability/usage.service';
import { UsageMetrics } from '@/core/observability/observability.constants';
import { SIGHT_CATEGORY_IDS } from '@/shared/config/categories/categories.config';
import { ErrorCodes } from '@/shared/config/error-codes';
import { Limits } from '@/shared/config/limits/limits.config';
import { normalizeLanguage } from '@/shared/config/languages/languages.config';
import { RateLimitService } from '@/shared/services/rate-limit/rate-limit.service';
import { bboxWhere, decodePolyline, haversineMeters, projectOntoPolyline, type BoundingBox, type LatLng } from '@/shared/utils/geo/geo.utils';
import { NearbyService } from '@/modules/places/services/nearby.service';
import { SUMMARY_PROMPT_VERSION, SummariesService } from '@/modules/places/services/summaries.service';
import { ListsService } from '@/modules/lists/lists.service';
import type { WikidataFacts, WikiSummary } from '@/integrations/wikimedia/interfaces/wikimedia.interfaces';
import type { OfflinePackSourceDto, CreateOfflinePackDto } from './dto/offline-pack.dto';

const BYTES_PER_PLACE_ESTIMATE = 40 * 1024;
const FINALIZE_POLL_MS = 15_000;
const FINALIZE_MAX_WAIT_MS = 15 * 60_000;

/**
 * Offline packs (§3.13). The pack is assembled on request from existing tables and downloaded in
 * pages; nothing is stored as a blob. Only Google content allowed by §4.2 is included (place_id and
 * coordinates); hours, ratings and Google photos are excluded.
 */
@Injectable()
export class OfflinePacksService implements OnModuleInit {
    private readonly logger = new Logger(OfflinePacksService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly jobs: JobsService,
        private readonly nearby: NearbyService,
        private readonly summaries: SummariesService,
        private readonly lists: ListsService,
        private readonly rateLimit: RateLimitService,
        private readonly usage: UsageService,
    ) {}

    onModuleInit() {
        this.jobs.registerHandler(JobTypes.OFFLINE_PACK_BUILD, (p: { packId: string }) => this.build(p.packId));
        this.jobs.registerHandler(JobTypes.OFFLINE_PACK_FINALIZE, (p: { packId: string; startedAt: number }) => this.finalize(p.packId, p.startedAt));
    }

    async list(userId: string) {
        const packs = await this.prisma.offlinePack.findMany({ where: { user_uuid: userId }, orderBy: { created_at: 'desc' } });
        return { data: packs.map((p) => this.present(p)), meta: { total_bytes: packs.reduce((s, p) => s + p.size_bytes, 0), max_packs: Limits.offline.maxPacks } };
    }

    async get(userId: string, id: string) {
        return this.present(await this.owned(userId, id));
    }

    private async owned(userId: string, id: string) {
        const pack = await this.prisma.offlinePack.findFirst({ where: { id, user_uuid: userId } });
        if (!pack) throw new NotFoundException({ message: 'Offline pack not found', code: 'pack_not_found' });
        return pack;
    }

    private present(p: OfflinePack) {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars -- left out of the response on purpose
        const { place_ids, ...rest } = p;
        return { ...rest, expired: p.expires_at < new Date() };
    }

    /** Place count and estimated size before downloading. */
    async preview(userId: string, dto: OfflinePackSourceDto) {
        const language = normalizeLanguage(dto.lang);
        const { places, bbox } = await this.collect(userId, dto, language, { warm: dto.source === 'AREA' });
        return { place_count: places.length, estimated_bytes: places.length * BYTES_PER_PLACE_ESTIMATE, bbox, max_places: Limits.offline.maxPlacesPerPack };
    }

    async create(userId: string, dto: CreateOfflinePackDto) {
        const count = await this.prisma.offlinePack.count({ where: { user_uuid: userId } });
        if (count >= Limits.offline.maxPacks) throw new ConflictException({ message: `You can keep up to ${Limits.offline.maxPacks} offline packs`, code: ErrorCodes.OfflinePacks.LIMIT_REACHED });
        this.consumeBuild(userId);
        const language = normalizeLanguage(dto.lang);
        const bbox = await this.sourceBBox(userId, dto);
        const pack = await this.prisma.offlinePack.create({
            data: {
                user_uuid: userId,
                name: dto.name.trim(),
                source: dto.source,
                source_id: dto.source === 'AREA' ? null : await this.resolveSourceId(userId, dto),
                bbox: bbox as unknown as Prisma.InputJsonValue,
                language,
                include_food: !!dto.include_food,
                status: 'BUILDING',
                expires_at: new Date(Date.now() + Limits.offline.expiryDays * 86_400_000),
            },
        });
        await this.jobs.enqueue({ type: JobTypes.OFFLINE_PACK_BUILD, payload: { packId: pack.id }, dedupeKey: `pack:${pack.id}`, priority: JobPriorities.HIGH, maxAttempts: 2 });
        return this.present(pack);
    }

    /** "Update": rebuild with fresh content and a new 30-day window. */
    async refresh(userId: string, id: string) {
        const pack = await this.owned(userId, id);
        if (pack.status === 'BUILDING') return this.present(pack);
        this.consumeBuild(userId);
        const updated = await this.prisma.offlinePack.update({ where: { id: pack.id }, data: { status: 'BUILDING', error: null } });
        await this.jobs.enqueue({ type: JobTypes.OFFLINE_PACK_BUILD, payload: { packId: pack.id }, dedupeKey: `pack:${pack.id}`, priority: JobPriorities.HIGH, maxAttempts: 2 });
        return this.present(updated);
    }

    async remove(userId: string, id: string) {
        await this.owned(userId, id);
        await this.prisma.offlinePack.delete({ where: { id } });
        return { message: 'Offline pack deleted' };
    }

    private consumeBuild(userId: string) {
        if (!this.rateLimit.tryConsume(`pack-build:${userId}`, Limits.offline.buildsPerDay, 86_400_000)) {
            throw new ConflictException({ message: `You can build up to ${Limits.offline.buildsPerDay} packs per day`, code: ErrorCodes.RateLimit.TOO_MANY_REQUESTS });
        }
    }

    private async resolveSourceId(userId: string, dto: OfflinePackSourceDto) {
        if (dto.source === 'LIST') return (await this.lists.resolve(userId, dto.source_id ?? 'default')).id;
        if (!dto.source_id) throw new BadRequestException('A saved route is required');
        const route = await this.prisma.route.findFirst({ where: { id: dto.source_id, user_uuid: userId } });
        if (!route) throw new NotFoundException('Route not found');
        return route.id;
    }

    private async sourceBBox(userId: string, dto: OfflinePackSourceDto): Promise<BoundingBox> {
        if (dto.source === 'AREA') {
            if (!dto.bbox) throw new BadRequestException('An area is required');
            const b = { minLat: Math.min(dto.bbox.min_lat, dto.bbox.max_lat), maxLat: Math.max(dto.bbox.min_lat, dto.bbox.max_lat), minLng: dto.bbox.min_lng, maxLng: dto.bbox.max_lng };
            const h = haversineMeters({ lat: b.minLat, lng: b.minLng }, { lat: b.maxLat, lng: b.minLng });
            const w = haversineMeters({ lat: (b.minLat + b.maxLat) / 2, lng: b.minLng }, { lat: (b.minLat + b.maxLat) / 2, lng: b.maxLng });
            if (h > Limits.offline.maxSideKm * 1000 + 100 || w > Limits.offline.maxSideKm * 1000 + 100) {
                throw new BadRequestException({
                    message: `Zoom in — an offline area can be up to ${Limits.offline.maxSideKm} × ${Limits.offline.maxSideKm} km`,
                    code: ErrorCodes.OfflinePacks.AREA_TOO_LARGE,
                });
            }
            return b;
        }
        const { bbox } = await this.collect(userId, dto, 'en', { warm: false });
        return bbox;
    }

    /** Places for a pack source, top by notability, max 300. */
    private async collect(userId: string, dto: OfflinePackSourceDto, language: string, opts: { warm: boolean; dense?: boolean }): Promise<{ places: Place[]; bbox: BoundingBox }> {
        const cats = [...SIGHT_CATEGORY_IDS, ...(dto.include_food ? (['FOOD'] as PlaceCategory[]) : [])];
        if (dto.source === 'LIST') {
            const list = await this.lists.resolve(userId, dto.source_id ?? 'default');
            const items = await this.prisma.placeListItem.findMany({ where: { list_uuid: list.id }, include: { place: true }, take: Limits.offline.maxPlacesPerPack });
            const places = items.map((i) => i.place);
            return { places, bbox: this.bboxOf(places) };
        }
        if (dto.source === 'ROUTE') {
            if (!dto.source_id) throw new BadRequestException('A saved route is required');
            const route = await this.prisma.route.findFirst({ where: { id: dto.source_id, user_uuid: userId } });
            if (!route) throw new NotFoundException('Route not found');
            const line = decodePolyline(route.encoded_polyline);
            if (opts.warm || opts.dense) {
                // Make sure places along the corridor are known.
                for (const p of line.filter((_, i) => i % Math.max(1, Math.floor(line.length / 8)) === 0).slice(0, 8)) {
                    await this.nearby.fetchArea(p, Math.min(5000, Math.max(1000, route.corridor_m * 2)), cats, language).catch(() => undefined);
                }
            }
            const box = this.bboxOf(
                line.map((p) => ({ lat: p.lat, lng: p.lng })),
                route.corridor_m,
            );
            const rows = await this.prisma.place.findMany({ where: { ...bboxWhere(box), primary_category: { in: cats } }, take: 3000 });
            const places = rows
                .filter((r) => projectOntoPolyline({ lat: r.lat, lng: r.lng }, line).offsetM <= route.corridor_m)
                .sort((a, b) => b.notability_score - a.notability_score)
                .slice(0, Limits.offline.maxPlacesPerPack);
            return { places, bbox: box };
        }
        const box = await this.sourceBBox(userId, dto);
        if (opts.warm || opts.dense) await this.warmArea(box, cats, language, !!opts.dense);
        const rows = await this.prisma.place.findMany({ where: { ...bboxWhere(box), primary_category: { in: cats } }, orderBy: { notability_score: 'desc' }, take: Limits.offline.maxPlacesPerPack });
        return { places: rows, bbox: box };
    }

    /** Fetches the area from the sources so the pack isn't limited to places someone already viewed. */
    private async warmArea(box: BoundingBox, cats: PlaceCategory[], language: string, dense: boolean) {
        const center = { lat: (box.minLat + box.maxLat) / 2, lng: (box.minLng + box.maxLng) / 2 };
        const halfDiag = haversineMeters(center, { lat: box.maxLat, lng: box.maxLng });
        if (!dense) {
            const radius = Math.min(10000, Math.max(500, halfDiag));
            await this.nearby.fetchArea(center, radius, cats, language).catch((e) => this.logger.warn(`Pack preview warm-up failed: ${(e as Error).message}`));
            return;
        }
        // Dense build: a grid of ≈ 2.5 km cells (max 4 × 4).
        const n = Math.min(4, Math.max(1, Math.ceil((halfDiag * 2) / 1000 / 5)));
        for (let i = 0; i < n; i++) {
            for (let j = 0; j < n; j++) {
                const p = { lat: box.minLat + ((i + 0.5) / n) * (box.maxLat - box.minLat), lng: box.minLng + ((j + 0.5) / n) * (box.maxLng - box.minLng) };
                const r = Math.min(10000, Math.max(1000, halfDiag / n + 300));
                await this.nearby.fetchArea(p, r, cats, language).catch((e) => this.logger.warn(`Pack cell fetch failed: ${(e as Error).message}`));
            }
        }
    }

    private bboxOf(points: LatLng[], padM = 200): BoundingBox {
        if (!points.length) return { minLat: 0, minLng: 0, maxLat: 0, maxLng: 0 };
        const dLat = padM / 111_320;
        const lats = points.map((p) => p.lat);
        const lngs = points.map((p) => p.lng);
        const midLat = (Math.min(...lats) + Math.max(...lats)) / 2;
        const dLng = padM / (111_320 * Math.cos((midLat * Math.PI) / 180) || 1);
        return { minLat: Math.min(...lats) - dLat, maxLat: Math.max(...lats) + dLat, minLng: Math.min(...lngs) - dLng, maxLng: Math.max(...lngs) + dLng };
    }

    /** Background job: choose places and queue missing summaries, then finalize when they're ready. */
    private async build(packId: string) {
        const pack = await this.prisma.offlinePack.findUnique({ where: { id: packId } });
        if (!pack || pack.status !== 'BUILDING') return;
        try {
            const { places } = await this.collect(
                pack.user_uuid,
                { source: pack.source, source_id: pack.source_id ?? undefined, bbox: this.toBBoxDto(pack.bbox), include_food: pack.include_food },
                pack.language,
                { warm: false, dense: true },
            );
            const ids = places.map((p) => p.id);
            await this.prisma.offlinePack.update({ where: { id: pack.id }, data: { place_ids: ids, place_count: ids.length } });
            const sights = places.filter((p) => p.primary_category !== 'FOOD').map((p) => p.id);
            const ready = await this.prisma.placeSummary.findMany({
                where: { place_uuid: { in: sights }, language: pack.language, length: 'SHORT', prompt_version: SUMMARY_PROMPT_VERSION, status: { in: ['READY', 'NO_SOURCES', 'HIDDEN'] } },
                select: { place_uuid: true },
            });
            const done = new Set(ready.map((r) => r.place_uuid));
            await this.summaries.queue(
                sights.filter((id) => !done.has(id)),
                pack.language,
                JobPriorities.LOW,
            );
            await this.jobs.enqueue({ type: JobTypes.OFFLINE_PACK_FINALIZE, payload: { packId: pack.id, startedAt: Date.now() }, dedupeKey: `pack-finalize:${pack.id}`, maxAttempts: 3 });
        } catch (e) {
            await this.prisma.offlinePack.update({ where: { id: pack.id }, data: { status: 'FAILED', error: String((e as Error).message).slice(0, 500) } });
            this.usage.increment(UsageMetrics.OFFLINE_PACK_FAILED);
            throw e;
        }
    }

    private async finalize(packId: string, startedAt: number) {
        const pack = await this.prisma.offlinePack.findUnique({ where: { id: packId } });
        if (!pack || pack.status !== 'BUILDING') return;
        const pendingSummaries = await this.prisma.backgroundJob.count({
            where: { type: JobTypes.SUMMARY_PREWARM, status: { in: ['PENDING', 'RUNNING'] }, dedupe_key: { in: pack.place_ids.map((id) => `summary:${id}:${pack.language}:SHORT`) } },
        });
        if (pendingSummaries > 0 && Date.now() - startedAt < FINALIZE_MAX_WAIT_MS) return { rescheduleInMs: FINALIZE_POLL_MS };
        // Size of the actual payload (pages), measured once.
        let bytes = 0;
        for (let offset = 0; offset < pack.place_ids.length; offset += Limits.offline.pageSize) {
            bytes += Buffer.byteLength(JSON.stringify(await this.page(pack, offset)));
        }
        bytes += pack.place_ids.length * 15 * 1024; // thumbnails (≤ 200 px) cached by the service worker
        await this.prisma.offlinePack.update({
            where: { id: pack.id },
            data: { status: 'READY', size_bytes: bytes, built_at: new Date(), expires_at: new Date(Date.now() + Limits.offline.expiryDays * 86_400_000) },
        });
        this.usage.increment(UsageMetrics.OFFLINE_PACK_BUILT);
        this.usage.increment(UsageMetrics.OFFLINE_PACK_BYTES, undefined, bytes);
        this.logger.log(`offline pack ${pack.id} READY places=${pack.place_ids.length} bytes=${bytes}`);
    }

    private toBBoxDto(b: unknown) {
        const box = b as BoundingBox;
        return { min_lat: box.minLat, min_lng: box.minLng, max_lat: box.maxLat, max_lng: box.maxLng };
    }

    /** Pack content in pages (cursor = offset). Page 0 also carries the user's lists. */
    async data(userId: string, id: string, cursor = 0) {
        const pack = await this.owned(userId, id);
        if (pack.status !== 'READY') throw new ConflictException({ message: 'This pack is still being prepared', code: 'pack_not_ready' });
        const page = await this.page(pack, cursor);
        const next = cursor + Limits.offline.pageSize;
        return {
            ...page,
            ...(cursor === 0 ? { lists: (await this.lists.findAll(userId)).data } : {}),
            meta: { pack_id: pack.id, built_at: pack.built_at, expires_at: pack.expires_at, total: pack.place_ids.length, next_cursor: next < pack.place_ids.length ? String(next) : null },
        };
    }

    private async page(pack: OfflinePack, offset: number) {
        const ids = pack.place_ids.slice(offset, offset + Limits.offline.pageSize);
        const userId = pack.user_uuid;
        const [places, summaries, snapshots, userPlaces, listItems, conversations] = await Promise.all([
            this.prisma.place.findMany({ where: { id: { in: ids } } }),
            this.prisma.placeSummary.findMany({ where: { place_uuid: { in: ids }, language: pack.language, length: 'SHORT', prompt_version: SUMMARY_PROMPT_VERSION, status: 'READY' } }),
            this.prisma.placeSourceSnapshot.findMany({ where: { place_uuid: { in: ids }, source: { in: ['WIKIPEDIA', 'WIKIDATA'] }, language: pack.language } }),
            this.prisma.userPlace.findMany({ where: { user_uuid: userId, place_uuid: { in: ids } } }),
            this.prisma.placeListItem.findMany({
                where: { place_uuid: { in: ids }, list: { user_uuid: userId } },
                select: { place_uuid: true, list_uuid: true, list: { select: { is_default: true } } },
            }),
            this.prisma.placeConversation.findMany({
                where: { user_uuid: userId, place_uuid: { in: ids } },
                include: { messages: { orderBy: { created_at: 'asc' }, take: Limits.qa.maxMessagesPerConversation } },
                orderBy: { last_message_at: 'desc' },
            }),
        ]);
        const byId = new Map(places.map((p) => [p.id, p]));
        const summary = new Map(summaries.map((s) => [s.place_uuid, s]));
        const wiki = new Map(snapshots.filter((s) => s.source === 'WIKIPEDIA' && !(s.payload as any)?.none).map((s) => [s.place_uuid, s.payload as unknown as WikiSummary]));
        const facts = new Map(snapshots.filter((s) => s.source === 'WIKIDATA').map((s) => [s.place_uuid, s.payload as unknown as WikidataFacts]));
        const up = new Map(userPlaces.map((u) => [u.place_uuid, u]));
        const coordsValidUntil = new Date(Date.now() + Limits.google.coordinatesTtlMs);
        return {
            places: ids
                .map((id) => byId.get(id))
                .filter(Boolean)
                .map((p) => {
                    const s = summary.get(p!.id);
                    const w = wiki.get(p!.id);
                    const f = facts.get(p!.id);
                    return {
                        id: p!.id,
                        name: p!.name,
                        category: p!.primary_category,
                        lat: p!.lat,
                        lng: p!.lng,
                        google_place_id: p!.google_place_id,
                        coordinates_valid_until: coordsValidUntil,
                        city: p!.city,
                        country: p!.country,
                        sources: p!.source_flags,
                        notability: p!.notability_score,
                        // Only Wikimedia thumbnails (≤ 200 px); Google photos are excluded from packs.
                        thumbnail_url: p!.thumbnail_url,
                        summary: s ? { content: s.content, source_refs: s.source_refs, generated_at: s.generated_at, language: s.language } : null,
                        wikipedia: w
                            ? { title: w.title, lang: w.lang, url: w.url, description: w.description ?? null }
                            : p!.wikipedia_title
                              ? { title: p!.wikipedia_title, lang: p!.wikipedia_lang, url: null, description: null }
                              : null,
                        facts: f ? { inception: f.inception ?? null, architects: f.architects, heritage: f.heritage, height_m: f.height_m ?? null, instance_of: f.instance_of, url: f.url } : null,
                        user_state: {
                            note: up.get(p!.id)?.note ?? null,
                            visited: up.get(p!.id)?.visited ?? false,
                            visited_at: up.get(p!.id)?.visited_at ?? null,
                            list_ids: listItems.filter((i) => i.place_uuid === p!.id).map((i) => i.list_uuid),
                            is_favorite: listItems.some((i) => i.place_uuid === p!.id && i.list.is_default),
                        },
                    };
                }),
            conversations: conversations.map((c) => ({
                id: c.id,
                place_id: c.place_uuid,
                title: c.title,
                message_count: c.message_count,
                last_message_at: c.last_message_at,
                messages: c.messages.map((m) => ({ id: m.id, role: m.role, content: m.content, citations: m.citations, status: m.status, created_at: m.created_at })),
            })),
        };
    }

    /** Server rows are kept only for bookkeeping; drop ones long past expiry. */
    @Cron(CronExpression.EVERY_DAY_AT_4AM)
    async purgeExpired() {
        const res = await this.prisma.offlinePack.deleteMany({ where: { expires_at: { lt: new Date(Date.now() - 7 * 86_400_000) } } });
        if (res.count) this.logger.log(`Purged ${res.count} expired offline pack(s)`);
    }
}
