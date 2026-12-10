import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type PlaceList } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditActions, AuditService } from '@/core/audit/audit.service';
import { ErrorCodes } from '@/shared/config/error-codes';
import { Limits } from '@/shared/config/limits/limits.config';
import { haversineMeters } from '@/shared/utils/geo/geo.utils';
import { normalizeName } from '@/shared/utils/text/text-similarity.utils';
import { PhotoUrlService } from '@/modules/places/services/photo-url.service';
import { PlaceStoreService } from '@/modules/places/services/place-store.service';
import { DEFAULT_LIST_ALIAS } from './lists.constants';
import type { CreateListDto, UpdateListDto } from './dto/list.dto';
import type { ListItemsQueryType } from './dto/list-items-query.schema';

@Injectable()
export class ListsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly photoUrls: PhotoUrlService,
        private readonly store: PlaceStoreService,
        private readonly audit: AuditService,
    ) {}

    /** Resolves `:id` (a uuid or `default`) to a list owned by the user. */
    async resolve(userId: string, idOrAlias: string): Promise<PlaceList> {
        const list =
            idOrAlias === DEFAULT_LIST_ALIAS
                ? await this.prisma.placeList.findFirst({ where: { user_uuid: userId, is_default: true } })
                : await this.prisma.placeList.findFirst({ where: { id: idOrAlias, user_uuid: userId } });
        if (!list) throw new NotFoundException({ message: 'List not found', code: 'list_not_found' });
        return list;
    }

    /** All lists, Favorites first, each with a 2×2 thumbnail mosaic. */
    async findAll(userId: string) {
        const lists = await this.prisma.placeList.findMany({
            where: { user_uuid: userId },
            orderBy: [{ is_default: 'desc' }, { position: 'asc' }, { created_at: 'asc' }],
            include: { items: { orderBy: { added_at: 'desc' }, take: 4, select: { place_uuid: true, snapshot_thumbnail_url: true, snapshot_category: true } } },
        });
        return {
            data: lists.map(({ items, ...l }) => ({
                ...l,
                mosaic: items.map((i) => ({ category: i.snapshot_category, thumbnail_url: this.photoUrls.snapshotToUrl(i.place_uuid, i.snapshot_thumbnail_url, 200) })),
            })),
        };
    }

    async create(userId: string, dto: CreateListDto) {
        const count = await this.prisma.placeList.count({ where: { user_uuid: userId } });
        if (count >= Limits.lists.maxLists) throw new ConflictException({ message: `You can have up to ${Limits.lists.maxLists} lists`, code: ErrorCodes.Lists.LIMIT_REACHED });
        const max = await this.prisma.placeList.aggregate({ where: { user_uuid: userId }, _max: { position: true } });
        try {
            return await this.prisma.placeList.create({
                data: { user_uuid: userId, name: dto.name, emoji: dto.emoji || null, position: (max._max.position ?? 0) + 1 },
            });
        } catch (e) {
            throw this.mapUnique(e);
        }
    }

    async update(userId: string, id: string, dto: UpdateListDto) {
        const list = await this.resolve(userId, id);
        if (list.is_default && dto.name !== undefined && dto.name !== list.name) {
            throw new ConflictException({ message: 'Favorites cannot be renamed', code: ErrorCodes.Lists.DEFAULT_LIST_PROTECTED });
        }
        try {
            return await this.prisma.placeList.update({
                where: { id: list.id },
                data: { ...(dto.name !== undefined ? { name: dto.name } : {}), ...(dto.emoji !== undefined ? { emoji: dto.emoji || null } : {}) },
            });
        } catch (e) {
            throw this.mapUnique(e);
        }
    }

    async remove(userId: string, id: string) {
        const list = await this.resolve(userId, id);
        if (list.is_default) throw new ConflictException({ message: 'Favorites cannot be deleted', code: ErrorCodes.Lists.DEFAULT_LIST_PROTECTED });
        await this.prisma.placeList.delete({ where: { id: list.id } });
        this.audit.log({ action: AuditActions.LIST_DELETED, actorId: userId, targetType: 'place_list', targetId: list.id, metadata: { items: list.item_count } });
        return { message: 'List deleted' };
    }

    async reorderLists(userId: string, ids: string[]) {
        const owned = await this.prisma.placeList.findMany({ where: { user_uuid: userId, id: { in: ids } }, select: { id: true } });
        if (owned.length !== new Set(ids).size) throw new NotFoundException('One or more lists were not found');
        await this.prisma.$transaction(ids.map((id, i) => this.prisma.placeList.update({ where: { id }, data: { position: i + 1 } })));
        return this.findAll(userId);
    }

    /**
     * Items of a list. Lists are capped at 1,000 places, so filtering / sorting (including distance
     * from the user) happens on the bounded set, then a page is returned with an offset cursor.
     */
    async items(userId: string, id: string, q: ListItemsQueryType) {
        const list = await this.resolve(userId, id);
        const where: Prisma.PlaceListItemWhereInput = { list_uuid: list.id, ...(q.category ? { snapshot_category: q.category as any } : {}) };
        const rows = await this.prisma.placeListItem.findMany({
            where,
            orderBy: q.sort === 'custom' ? [{ position: 'asc' }, { added_at: 'asc' }] : [{ added_at: 'desc' }],
            take: Limits.lists.maxItemsPerList,
        });
        const needle = q.q ? normalizeName(q.q) : null;
        const items = needle ? rows.filter((r) => normalizeName(r.snapshot_name).includes(needle)) : rows;
        const from = q.lat != null && q.lng != null ? { lat: q.lat, lng: q.lng } : null;
        const withDistance = items.map((r) => ({ r, d: from ? Math.round(haversineMeters(from, { lat: r.snapshot_lat, lng: r.snapshot_lng })) : null }));
        if (q.sort === 'name') withDistance.sort((a, b) => a.r.snapshot_name.localeCompare(b.r.snapshot_name));
        if (q.sort === 'distance') {
            if (!from) throw new BadRequestException('lat and lng are required to sort by distance');
            withDistance.sort((a, b) => (a.d ?? 0) - (b.d ?? 0));
        }
        const offset = q.cursor ?? 0;
        const page = withDistance.slice(offset, offset + q.limit);
        const userPlaces = await this.prisma.userPlace.findMany({
            where: { user_uuid: userId, place_uuid: { in: page.map((p) => p.r.place_uuid) } },
            select: { place_uuid: true, note: true, visited: true, visited_at: true },
        });
        const up = new Map(userPlaces.map((u) => [u.place_uuid, u]));
        return {
            list,
            data: page.map(({ r, d }) => ({
                place_id: r.place_uuid,
                name: r.snapshot_name,
                category: r.snapshot_category,
                lat: r.snapshot_lat,
                lng: r.snapshot_lng,
                thumbnail_url: this.photoUrls.snapshotToUrl(r.place_uuid, r.snapshot_thumbnail_url, 200),
                position: r.position,
                added_at: r.added_at,
                distance_m: d,
                note: up.get(r.place_uuid)?.note ?? null,
                visited: up.get(r.place_uuid)?.visited ?? false,
                visited_at: up.get(r.place_uuid)?.visited_at ?? null,
            })),
            meta: { total: withDistance.length, next_cursor: offset + q.limit < withDistance.length ? String(offset + q.limit) : null },
        };
    }

    /** Adds a place (idempotent) with a snapshot of name, category, coordinates and thumbnail. */
    async addItem(userId: string, id: string, placeId: string) {
        const list = await this.resolve(userId, id);
        const place = await this.store.getOrThrow(placeId);
        const existing = await this.prisma.placeListItem.findUnique({ where: { list_uuid_place_uuid: { list_uuid: list.id, place_uuid: placeId } } });
        if (existing) return { list_id: list.id, place_id: placeId, added: false };
        if (list.item_count >= Limits.lists.maxItemsPerList) {
            throw new ConflictException({ message: `A list can hold up to ${Limits.lists.maxItemsPerList} places`, code: ErrorCodes.Lists.ITEM_LIMIT_REACHED });
        }
        try {
            await this.prisma.$transaction(async (tx) => {
                const max = await tx.placeListItem.aggregate({ where: { list_uuid: list.id }, _max: { position: true } });
                await tx.placeListItem.create({
                    data: {
                        list_uuid: list.id,
                        place_uuid: placeId,
                        position: (max._max.position ?? -1) + 1,
                        snapshot_name: place.name,
                        snapshot_category: place.primary_category,
                        snapshot_lat: place.lat,
                        snapshot_lng: place.lng,
                        snapshot_thumbnail_url: this.photoUrls.thumbnailToSnapshot(this.store.toThumbnail(place)),
                    },
                });
                await tx.placeList.update({ where: { id: list.id }, data: { item_count: { increment: 1 } } });
            });
        } catch (e) {
            if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return { list_id: list.id, place_id: placeId, added: false };
            throw e;
        }
        return { list_id: list.id, place_id: placeId, added: true };
    }

    async removeItem(userId: string, id: string, placeId: string) {
        const list = await this.resolve(userId, id);
        await this.prisma.$transaction(async (tx) => {
            const res = await tx.placeListItem.deleteMany({ where: { list_uuid: list.id, place_uuid: placeId } });
            if (res.count) await tx.placeList.update({ where: { id: list.id }, data: { item_count: { decrement: res.count } } });
        });
        return { list_id: list.id, place_id: placeId, removed: true };
    }

    /** Moves one item to a new position in custom order. */
    async moveItem(userId: string, id: string, placeId: string, position: number) {
        const list = await this.resolve(userId, id);
        const items = await this.prisma.placeListItem.findMany({ where: { list_uuid: list.id }, orderBy: [{ position: 'asc' }, { added_at: 'asc' }], select: { place_uuid: true } });
        const ids = items.map((i) => i.place_uuid);
        const from = ids.indexOf(placeId);
        if (from < 0) throw new NotFoundException('Place is not in this list');
        ids.splice(from, 1);
        ids.splice(Math.min(position, ids.length), 0, placeId);
        await this.writeOrder(list.id, ids);
        return { list_id: list.id, place_id: placeId, position: ids.indexOf(placeId) };
    }

    async reorderItems(userId: string, id: string, placeIds: string[]) {
        const list = await this.resolve(userId, id);
        const items = await this.prisma.placeListItem.findMany({ where: { list_uuid: list.id }, orderBy: [{ position: 'asc' }], select: { place_uuid: true } });
        const known = new Set(items.map((i) => i.place_uuid));
        const ordered = placeIds.filter((p) => known.has(p));
        const rest = items.map((i) => i.place_uuid).filter((p) => !ordered.includes(p));
        await this.writeOrder(list.id, [...ordered, ...rest]);
        return { list_id: list.id, count: known.size };
    }

    private async writeOrder(listId: string, placeIds: string[]) {
        await this.prisma.$transaction(placeIds.map((pid, i) => this.prisma.placeListItem.update({ where: { list_uuid_place_uuid: { list_uuid: listId, place_uuid: pid } }, data: { position: i } })));
    }

    /** Which of the user's lists contain this place (for "Save to list…"). */
    async listsForPlace(userId: string, placeId: string) {
        const lists = await this.prisma.placeList.findMany({
            where: { user_uuid: userId },
            orderBy: [{ is_default: 'desc' }, { position: 'asc' }],
            select: { id: true, name: true, emoji: true, is_default: true, item_count: true, items: { where: { place_uuid: placeId }, select: { id: true } } },
        });
        return { data: lists.map(({ items, ...l }) => ({ ...l, contains: items.length > 0 })) };
    }

    /**
     * Every saved place with the lists it belongs to, for map markers (heart / bookmark badges).
     * Saved places stay visible on the map regardless of category filter.
     */
    async savedPlaces(userId: string) {
        const items = await this.prisma.placeListItem.findMany({
            where: { list: { user_uuid: userId } },
            select: { place_uuid: true, list_uuid: true, snapshot_name: true, snapshot_category: true, snapshot_lat: true, snapshot_lng: true, list: { select: { is_default: true } } },
            take: 5000,
        });
        const map = new Map<string, { place_id: string; name: string; category: string; lat: number; lng: number; list_ids: string[]; is_favorite: boolean }>();
        for (const i of items) {
            const e = map.get(i.place_uuid) ?? {
                place_id: i.place_uuid,
                name: i.snapshot_name,
                category: i.snapshot_category,
                lat: i.snapshot_lat,
                lng: i.snapshot_lng,
                list_ids: [],
                is_favorite: false,
            };
            e.list_ids.push(i.list_uuid);
            e.is_favorite ||= i.list.is_default;
            map.set(i.place_uuid, e);
        }
        return { data: [...map.values()] };
    }

    private mapUnique(e: unknown) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
            return new ConflictException({ message: 'You already have a list with that name', code: ErrorCodes.Lists.NAME_TAKEN });
        }
        return e;
    }
}
