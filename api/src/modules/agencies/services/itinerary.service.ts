import { BadRequestException, Injectable, Logger, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import type { ItineraryItem, Prisma, Trip } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { ErrorCodes } from '@/shared/config/error-codes';
import { Limits } from '@/shared/config/limits/limits.config';
import { TripAccessService } from './trip-access.service';
import { TripNotifyService } from './trip-notify.service';
import { statusOf, toDate, toDay } from '../utils/trip-dates.utils';
import type { CreateItineraryItemDto, UpdateItineraryItemDto } from '../dto/workspace.dto';
import type { ItineraryItemView } from '../interfaces/workspace.interface';

export const ITINERARY_ORDER: Prisma.ItineraryItemOrderByWithRelationInput[] = [{ day: 'asc' }, { start_time: { sort: 'asc', nulls: 'last' } }, { position: 'asc' }, { created_at: 'asc' }];

const weekday = (day: Date) => day.toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });

/**
 * The trip's day-by-day itinerary (spec §12.8). The agency's staff build it; every traveller gets it in
 * the app, and changes to a trip that isn't over reach them as a push notification.
 */
@Injectable()
export class ItineraryService {
    private readonly logger = new Logger(ItineraryService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly access: TripAccessService,
        private readonly notify: TripNotifyService,
    ) {}

    async list(userId: string, tripId: string): Promise<ItineraryItemView[]> {
        await this.access.staff(userId, tripId);
        const rows = await this.prisma.itineraryItem.findMany({ where: { trip_uuid: tripId }, orderBy: ITINERARY_ORDER });
        return rows.map(toItemView);
    }

    async create(userId: string, tripId: string, dto: CreateItineraryItemDto) {
        const { trip } = await this.access.staff(userId, tripId);
        const count = await this.prisma.itineraryItem.count({ where: { trip_uuid: tripId } });
        if (count >= Limits.agency.maxItineraryItems) {
            throw new UnprocessableEntityException({ message: `A trip can have at most ${Limits.agency.maxItineraryItems} itinerary entries`, code: ErrorCodes.Agencies.ITINERARY_LIMIT_REACHED });
        }
        const data = await this.data(trip, dto);
        const item = await this.prisma.itineraryItem.create({ data: { trip_uuid: tripId, ...data } as Prisma.ItineraryItemUncheckedCreateInput });
        if (dto.notify !== false) void this.announce(trip, item, `New on ${weekday(item.day)}: ${item.title}${item.start_time ? ` at ${item.start_time}` : ''}`);
        return toItemView(item);
    }

    async update(userId: string, tripId: string, itemId: string, dto: UpdateItineraryItemDto) {
        const { trip } = await this.access.staff(userId, tripId);
        const before = await this.find(tripId, itemId);
        const data = await this.data(trip, dto);
        const item = await this.prisma.itineraryItem.update({ where: { id: itemId }, data });
        if (dto.notify !== false) {
            const message = describeChange(before, item);
            if (message) void this.announce(trip, item, message);
        }
        return toItemView(item);
    }

    async remove(userId: string, tripId: string, itemId: string, notify = true) {
        const { trip } = await this.access.staff(userId, tripId);
        const item = await this.find(tripId, itemId);
        await this.prisma.itineraryItem.delete({ where: { id: itemId } });
        if (notify) void this.announce(trip, item, `Cancelled: ${item.title} on ${weekday(item.day)}${item.start_time ? ` at ${item.start_time}` : ''}`);
        return { deleted: true };
    }

    /** Swaps when and where-in-the-day two entries happen (weather replanning). */
    async swap(trip: Trip, a: ItineraryItem, b: ItineraryItem) {
        await this.prisma.$transaction([
            this.prisma.itineraryItem.update({ where: { id: a.id }, data: { day: b.day, start_time: b.start_time, end_time: b.end_time } }),
            this.prisma.itineraryItem.update({ where: { id: b.id }, data: { day: a.day, start_time: a.start_time, end_time: a.end_time } }),
        ]);
        const when = (x: ItineraryItem) => `${weekday(x.day)}${x.start_time ? ` ${x.start_time}` : ''}`;
        await this.announce(trip, a, `Rain expected: ${a.title} moved to ${when(b)}, ${b.title} to ${when(a)}.`);
    }

    /** Push to the travellers the entry is for, unless the trip is over. */
    private async announce(trip: Trip, item: Pick<ItineraryItem, 'group_uuid'>, body: string) {
        try {
            if (statusOf(trip) === 'past') return;
            const users = await this.access.travellerIds(trip.id, item.group_uuid);
            const org = await this.prisma.organization.findUnique({ where: { id: trip.org_uuid }, select: { name: true, app_name: true } });
            await this.notify.push(users, { title: `${trip.name}: plan updated`, body, url: `/trip/${trip.id}`, tag: `itinerary-${trip.id}` });
            this.logger.log(`Itinerary change on trip ${trip.id} (${org?.app_name ?? org?.name}) pushed to ${users.length} traveller(s)`);
        } catch (e) {
            this.logger.warn(`Itinerary notification failed: ${(e as Error).message}`);
        }
    }

    private async find(tripId: string, itemId: string) {
        const item = await this.prisma.itineraryItem.findFirst({ where: { id: itemId, trip_uuid: tripId } });
        if (!item) throw new NotFoundException('Itinerary entry not found');
        return item;
    }

    /** Validated fields: the day falls inside the trip, the group is the trip's, a picked place fills the position. */
    private async data(trip: Trip, dto: UpdateItineraryItemDto): Promise<Prisma.ItineraryItemUncheckedUpdateInput> {
        let day: Date | undefined;
        if (dto.day) {
            day = toDate(dto.day);
            if (Number.isNaN(day.getTime()) || day < trip.starts_on || day > trip.ends_on) {
                throw new BadRequestException({ message: `Pick a day between ${toDay(trip.starts_on)} and ${toDay(trip.ends_on)}`, code: ErrorCodes.Agencies.ITINERARY_DAY_OUTSIDE_TRIP });
            }
        }
        if (dto.group_id) {
            const g = await this.prisma.travelGroup.findFirst({ where: { id: dto.group_id, trip_uuid: trip.id }, select: { id: true } });
            if (!g) throw new NotFoundException('Group not found');
        }
        let { lat, lng, place_name, address } = dto;
        if (dto.place_id && (lat == null || lng == null)) {
            const place = await this.prisma.place.findUnique({ where: { id: dto.place_id }, select: { lat: true, lng: true, name: true, city: true } });
            if (!place) throw new NotFoundException('Place not found');
            lat = place.lat;
            lng = place.lng;
            place_name = place_name ?? place.name;
            address = address ?? place.city;
        }
        const hasLat = lat !== undefined;
        if (hasLat !== (lng !== undefined) || (hasLat && (lat === null) !== (lng === null))) throw new BadRequestException('Give both latitude and longitude');
        if (dto.start_time && dto.end_time && dto.end_time < dto.start_time) throw new BadRequestException("The end time can't be before the start");
        return {
            day,
            start_time: dto.start_time,
            end_time: dto.end_time,
            kind: dto.kind,
            title: dto.title,
            notes: dto.notes,
            group_uuid: dto.group_id,
            place_name,
            lat,
            lng,
            address,
            local_address: dto.local_address,
            place_id: dto.place_id,
            outdoor: dto.outdoor,
        };
    }
}

/** "Lunch moved to 13:30", "Dinner now at Peskesi", or null when nothing travellers care about changed. */
export function describeChange(before: ItineraryItem, after: ItineraryItem): string | null {
    const dayChanged = before.day.getTime() !== after.day.getTime();
    const timeChanged = before.start_time !== after.start_time;
    const placeChanged = before.place_name !== after.place_name || before.lat !== after.lat || before.lng !== after.lng;
    const parts: string[] = [];
    if (dayChanged || timeChanged) parts.push(`moved to ${dayChanged ? `${weekday(after.day)} ` : ''}${after.start_time ?? ''}`.trim());
    if (placeChanged && after.place_name) parts.push(`now at ${after.place_name}`);
    if (parts.length) return `${after.title} ${parts.join(', ')}`;
    if (before.title !== after.title || before.notes !== after.notes || before.kind !== after.kind || before.end_time !== after.end_time) return `${after.title}: details updated`;
    return null;
}

export const toItemView = (r: ItineraryItem): ItineraryItemView => ({
    id: r.id,
    day: toDay(r.day),
    start_time: r.start_time,
    end_time: r.end_time,
    kind: r.kind,
    title: r.title,
    notes: r.notes,
    group_id: r.group_uuid,
    place_name: r.place_name,
    lat: r.lat,
    lng: r.lng,
    address: r.address,
    local_address: r.local_address,
    place_id: r.place_id,
    outdoor: r.outdoor,
    updated_at: r.updated_at,
});
