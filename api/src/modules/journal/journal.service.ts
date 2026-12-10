import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
// eslint-disable-next-line @typescript-eslint/no-require-imports -- CommonJS module; esModuleInterop is off
import sharp = require('sharp');
import type { Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { JobsService } from '@/core/jobs/jobs.service';
import { JobTypes } from '@/core/jobs/jobs.constants';
import { GcsService } from '@/integrations/storage/gcs/services/gcs.service';
import { GcsFolders } from '@/integrations/storage/gcs/config/gcs-folders.config';
import { GeocodingAdapter } from '@/integrations/geocoding/geocoding.adapter';
import { GoogleStaticMapsService } from '@/integrations/google/static-maps/google-static-maps.service';
import { ErrorCodes } from '@/shared/config/error-codes';
import { Limits } from '@/shared/config/limits/limits.config';
import { CacheService } from '@/shared/services/cache/cache.service';
import { PlaceStoreService } from '@/modules/places/services/place-store.service';
import { PhotoUrlService } from '@/modules/places/services/photo-url.service';
import { ListsService } from '@/modules/lists/lists.service';
import type { UpdateUserPlaceDto } from './dto/update-user-place.dto';
import type { JournalQueryType, RecapQueryType } from './dto/journal-query.schema';

const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
const SIGNED_URL_MINUTES = 60;

const dayStart = (s: string) => new Date(s.length === 10 ? `${s}T00:00:00.000Z` : s);
const dayEnd = (s: string) => new Date(s.length === 10 ? `${s}T23:59:59.999Z` : s);

@Injectable()
export class JournalService implements OnModuleInit {
    private readonly logger = new Logger(JournalService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly gcs: GcsService,
        private readonly jobs: JobsService,
        private readonly geocoding: GeocodingAdapter,
        private readonly staticMaps: GoogleStaticMapsService,
        private readonly cache: CacheService,
        private readonly store: PlaceStoreService,
        private readonly photoUrls: PhotoUrlService,
        private readonly lists: ListsService,
    ) {}

    onModuleInit() {
        // Removes a stored journal file; retried with backoff if storage is unavailable.
        this.jobs.registerHandler(JobTypes.JOURNAL_FILE_DELETE, async (payload: { path: string }) => {
            try {
                await this.gcs.deleteImage({ filename: payload.path });
            } catch (e) {
                if (/No such object|404/i.test((e as Error).message)) return;
                throw e;
            }
        });
    }

    /** Note, visited state and visited date for a place (independent of lists). */
    async updateUserPlace(userId: string, placeId: string, dto: UpdateUserPlaceDto) {
        const place = await this.store.getOrThrow(placeId);
        const data: Prisma.UserPlaceUncheckedUpdateInput = {};
        if (dto.note !== undefined) data.note = dto.note?.trim() ? dto.note.trim() : null;
        if (dto.visited !== undefined) {
            data.visited = dto.visited;
            data.visited_at = dto.visited ? (dto.visited_at ? new Date(dto.visited_at) : new Date()) : null;
        } else if (dto.visited_at) {
            data.visited_at = new Date(dto.visited_at);
        }
        if (data.visited_at instanceof Date && data.visited_at.getTime() > Date.now() + 86_400_000) throw new BadRequestException('Visited date cannot be in the future');
        const up = await this.prisma.userPlace.upsert({
            where: { user_uuid_place_uuid: { user_uuid: userId, place_uuid: placeId } },
            create: { user_uuid: userId, place_uuid: placeId, ...(data as any) },
            update: data,
        });
        if (up.visited && !place.locality_checked_at) void this.fillLocality([placeId]);
        return { place_id: placeId, note: up.note, visited: up.visited, visited_at: up.visited_at };
    }

    /** Visited places, newest first, with notes and photos (timeline). */
    async journal(userId: string, q: JournalQueryType) {
        const where: Prisma.UserPlaceWhereInput = {
            user_uuid: userId,
            visited: true,
            ...(q.from || q.to ? { visited_at: { ...(q.from ? { gte: dayStart(q.from) } : {}), ...(q.to ? { lte: dayEnd(q.to) } : {}) } } : {}),
        };
        const offset = q.cursor ?? 0;
        const [rows, total, stats] = await Promise.all([
            this.prisma.userPlace.findMany({
                where,
                orderBy: [{ visited_at: 'desc' }, { created_at: 'desc' }],
                skip: offset,
                take: q.limit,
                include: { place: true },
            }),
            this.prisma.userPlace.count({ where }),
            this.stats(userId),
        ]);
        const missing = rows.filter((r) => !r.place.locality_checked_at).map((r) => r.place_uuid);
        if (missing.length) void this.fillLocality(missing.slice(0, 10));
        const photos = await this.photosFor(
            userId,
            rows.map((r) => r.place_uuid),
        );
        return {
            data: rows.map((r) => ({
                place_id: r.place_uuid,
                name: r.place.name,
                category: r.place.primary_category,
                lat: r.place.lat,
                lng: r.place.lng,
                city: r.place.city,
                country: r.place.country,
                country_code: r.place.country_code,
                thumbnail_url: this.photoUrls.thumbnailUrl(r.place_uuid, this.store.toThumbnail(r.place), 200),
                note: r.note,
                visited_at: r.visited_at,
                photos: photos.get(r.place_uuid) ?? [],
            })),
            meta: { total, next_cursor: offset + q.limit < total ? String(offset + q.limit) : null, stats },
        };
    }

    /** Every visited place (coordinates only) for the visited map. */
    async visitedMap(userId: string) {
        const rows = await this.prisma.userPlace.findMany({
            where: { user_uuid: userId, visited: true },
            select: { place_uuid: true, visited_at: true, place: { select: { name: true, primary_category: true, lat: true, lng: true } } },
            orderBy: { visited_at: 'desc' },
            take: 5000,
        });
        return { data: rows.map((r) => ({ place_id: r.place_uuid, name: r.place.name, category: r.place.primary_category, lat: r.place.lat, lng: r.place.lng, visited_at: r.visited_at })) };
    }

    async stats(userId: string) {
        const rows = await this.prisma.userPlace.findMany({ where: { user_uuid: userId, visited: true }, select: { place: { select: { city: true, country_code: true, country: true } } } });
        const cities = new Set(rows.map((r) => (r.place.city ? `${r.place.city}|${r.place.country_code}` : null)).filter(Boolean));
        const countries = new Set(rows.map((r) => r.place.country_code ?? r.place.country).filter(Boolean));
        return { places: rows.length, cities: cities.size, countries: countries.size };
    }

    /** Journal photo upload: re-encoded server-side (≤ 2048 px, all metadata incl. location stripped). */
    async uploadPhoto(userId: string, placeId: string, file: { buffer: Buffer; mimetype: string; size: number }, caption?: string, takenAt?: string) {
        if (!ALLOWED_MIME.includes(file.mimetype)) throw new BadRequestException('Unsupported image type');
        await this.store.getOrThrow(placeId);
        const count = await this.prisma.journalPhoto.count({ where: { user_uuid: userId, place_uuid: placeId } });
        if (count >= Limits.journal.maxPhotosPerPlace) {
            throw new ConflictException({ message: `Up to ${Limits.journal.maxPhotosPerPlace} photos per place`, code: ErrorCodes.Journal.PHOTO_LIMIT_REACHED });
        }
        let image: Buffer;
        try {
            // sharp drops EXIF/GPS metadata unless withMetadata() is called.
            image = await sharp(file.buffer, { failOn: 'error' })
                .rotate()
                .resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true })
                .jpeg({ quality: 82, mozjpeg: true })
                .toBuffer();
        } catch {
            throw new BadRequestException('The image could not be read');
        }
        const used = await this.prisma.document.aggregate({ where: { user_uuid: userId }, _sum: { size: true } });
        if ((used._sum.size ?? 0) + image.length > Limits.journal.maxBytesPerUser) {
            throw new ConflictException({ message: 'Photo storage is full — delete some photos first', code: ErrorCodes.Journal.STORAGE_LIMIT_REACHED });
        }
        const uploaded = await this.gcs.uploadImageFromBuffer(image, `${placeId}.jpg`, 'image/jpeg', `${GcsFolders.journal}/${userId}`);
        try {
            const photo = await this.prisma.$transaction(async (tx) => {
                const doc = await tx.document.create({
                    data: { user_uuid: userId, filename: `${placeId}.jpg`, mimetype: 'image/jpeg', size: image.length, url: uploaded.url, path: uploaded.path, type: 'IMAGE' },
                });
                return tx.journalPhoto.create({
                    data: { user_uuid: userId, place_uuid: placeId, document_uuid: doc.id, caption: caption?.trim() || null, taken_at: takenAt ? new Date(takenAt) : null },
                    include: { document: true },
                });
            });
            return { id: photo.id, caption: photo.caption, taken_at: photo.taken_at, created_at: photo.created_at, url: await this.signedUrl(photo.document.path) };
        } catch (e) {
            await this.jobs.enqueue({ type: JobTypes.JOURNAL_FILE_DELETE, payload: { path: uploaded.path }, dedupeKey: `file:${uploaded.path}` });
            throw e;
        }
    }

    async deletePhoto(userId: string, placeId: string, photoId: string) {
        const photo = await this.prisma.journalPhoto.findFirst({ where: { id: photoId, user_uuid: userId, place_uuid: placeId }, include: { document: true } });
        if (!photo) throw new NotFoundException('Photo not found');
        await this.prisma.document.delete({ where: { id: photo.document_uuid } }); // cascades to the journal photo
        await this.jobs.enqueue({ type: JobTypes.JOURNAL_FILE_DELETE, payload: { path: photo.document.path }, dedupeKey: `file:${photo.document.path}` });
        return { message: 'Photo deleted' };
    }

    async listPhotos(userId: string, placeId: string) {
        return { data: (await this.photosFor(userId, [placeId])).get(placeId) ?? [] };
    }

    /** Trip recap: visited places in visit order, first photo each, and a static map of them. */
    async recap(userId: string, q: RecapQueryType) {
        let rows: {
            place_uuid: string;
            note: string | null;
            visited_at: Date | null;
            place: { name: string; primary_category: string; lat: number; lng: number; city: string | null; country: string | null };
        }[];
        let title: string;
        if (q.list_id) {
            const list = await this.lists.resolve(userId, q.list_id);
            const items = await this.prisma.placeListItem.findMany({ where: { list_uuid: list.id }, orderBy: { position: 'asc' }, include: { place: true } });
            const ups = await this.prisma.userPlace.findMany({ where: { user_uuid: userId, place_uuid: { in: items.map((i) => i.place_uuid) } } });
            const up = new Map(ups.map((u) => [u.place_uuid, u]));
            rows = items
                .map((i) => ({
                    place_uuid: i.place_uuid,
                    note: up.get(i.place_uuid)?.note ?? null,
                    visited_at: up.get(i.place_uuid)?.visited ? up.get(i.place_uuid)!.visited_at : null,
                    place: i.place,
                }))
                .sort((a, b) => (a.visited_at && b.visited_at ? a.visited_at.getTime() - b.visited_at.getTime() : a.visited_at ? -1 : b.visited_at ? 1 : 0));
            title = list.name;
        } else {
            rows = await this.prisma.userPlace.findMany({
                where: { user_uuid: userId, visited: true, ...(q.from || q.to ? { visited_at: { ...(q.from ? { gte: dayStart(q.from) } : {}), ...(q.to ? { lte: dayEnd(q.to) } : {}) } } : {}) },
                orderBy: { visited_at: 'asc' },
                include: { place: true },
                take: 500,
            });
            title = 'Trip recap';
        }
        const photos = await this.photosFor(
            userId,
            rows.map((r) => r.place_uuid),
            1,
        );
        let staticMap: string | null = null;
        if (rows.length) {
            try {
                const img = await this.staticMaps.render({
                    markers: rows.slice(0, 60).map((r, i) => ({ lat: r.place.lat, lng: r.place.lng, label: i < 9 ? String(i + 1) : undefined })),
                    width: 640,
                    height: 360,
                });
                staticMap = `data:${img.contentType};base64,${img.body.toString('base64')}`;
            } catch (e) {
                this.logger.warn(`Recap static map unavailable: ${(e as Error).message}`);
            }
        }
        const dates = rows.map((r) => r.visited_at).filter(Boolean) as Date[];
        return {
            title,
            from: dates.length ? new Date(Math.min(...dates.map((d) => d.getTime()))) : null,
            to: dates.length ? new Date(Math.max(...dates.map((d) => d.getTime()))) : null,
            static_map: staticMap,
            places: rows.map((r, i) => ({
                index: i + 1,
                place_id: r.place_uuid,
                name: r.place.name,
                category: r.place.primary_category,
                lat: r.place.lat,
                lng: r.place.lng,
                city: r.place.city,
                country: r.place.country,
                visited_at: r.visited_at,
                note: r.note,
                photo_url: photos.get(r.place_uuid)?.[0]?.url ?? null,
            })),
        };
    }

    async exportRows(userId: string) {
        return this.prisma.userPlace.findMany({ where: { user_uuid: userId, visited: true }, orderBy: { visited_at: 'asc' }, include: { place: true } });
    }

    async exportCsv(userId: string): Promise<string> {
        const rows = await this.exportRows(userId);
        const esc = (v: unknown) => {
            const s = v == null ? '' : String(v);
            // Guard against CSV formula injection when opened in spreadsheets.
            const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
            return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
        };
        const header = ['name', 'category', 'latitude', 'longitude', 'visited_at', 'city', 'country', 'note'];
        const lines = rows.map((r) => [r.place.name, r.place.primary_category, r.place.lat, r.place.lng, r.visited_at?.toISOString(), r.place.city, r.place.country, r.note].map(esc).join(','));
        return '﻿' + [header.join(','), ...lines].join('\r\n');
    }

    async exportGpx(userId: string): Promise<string> {
        const rows = await this.exportRows(userId);
        const x = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        const wpts = rows
            .map(
                (r) =>
                    `  <wpt lat="${r.place.lat.toFixed(6)}" lon="${r.place.lng.toFixed(6)}">\n    <name>${x(r.place.name)}</name>\n` +
                    (r.visited_at ? `    <time>${r.visited_at.toISOString()}</time>\n` : '') +
                    (r.note ? `    <desc>${x(r.note)}</desc>\n` : '') +
                    `    <type>${r.place.primary_category}</type>\n  </wpt>`,
            )
            .join('\n');
        return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="TripMe" xmlns="http://www.topografix.com/GPX/1/1">\n  <metadata><name>TripMe visited places</name></metadata>\n${wpts}\n</gpx>\n`;
    }

    private async photosFor(userId: string, placeIds: string[], perPlace: number = Limits.journal.maxPhotosPerPlace) {
        const out = new Map<string, { id: string; caption: string | null; taken_at: Date | null; created_at: Date; url: string | null }[]>();
        if (!placeIds.length) return out;
        const photos = await this.prisma.journalPhoto.findMany({
            where: { user_uuid: userId, place_uuid: { in: placeIds } },
            orderBy: { created_at: 'asc' },
            include: { document: { select: { path: true } } },
        });
        for (const p of photos) {
            const list = out.get(p.place_uuid) ?? [];
            if (list.length >= perPlace) continue;
            list.push({ id: p.id, caption: p.caption, taken_at: p.taken_at, created_at: p.created_at, url: await this.signedUrl(p.document.path) });
            out.set(p.place_uuid, list);
        }
        return out;
    }

    /** Short-lived signed read URL (bucket stays private); memoised for most of its lifetime. */
    private async signedUrl(path: string): Promise<string | null> {
        try {
            return await this.cache.wrap(`signed:${path}`, (SIGNED_URL_MINUTES - 10) * 60_000, () => this.gcs.getSignedUrlForPath(path, SIGNED_URL_MINUTES));
        } catch (e) {
            this.logger.warn(`Could not sign journal photo URL: ${(e as Error).message}`);
            return null;
        }
    }

    /** Looks up city / country for places (public coordinates only) and stores it on the place. */
    private async fillLocality(placeIds: string[]) {
        for (const id of placeIds) {
            try {
                const place = await this.prisma.place.findUnique({ where: { id }, select: { lat: true, lng: true, locality_checked_at: true } });
                if (!place || place.locality_checked_at) continue;
                const loc = await this.geocoding.locality({ lat: place.lat, lng: place.lng });
                await this.prisma.place.update({ where: { id }, data: { ...loc, locality_checked_at: new Date() } });
            } catch (e) {
                this.logger.warn(`Locality lookup failed for ${id}: ${(e as Error).message}`);
            }
        }
    }
}
