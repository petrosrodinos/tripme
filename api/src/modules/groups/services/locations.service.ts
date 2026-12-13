import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { RateLimitService } from '@/shared/services/rate-limit/rate-limit.service';
import { Limits } from '@/shared/config/limits/limits.config';
import { GroupRealtimeService, type ListenerFilter } from './group-realtime.service';
import { ArrivalsService } from './arrivals.service';
import { isTraveller } from './groups.service';
import { TripGroupEvents, type TravellerLocationEvent } from '../groups.events';
import type { UpdateLocationDto } from '../dto/location.dto';
import { GroupStreamEvents, type LocationEventData } from '../interfaces/groups.interface';

/** Live positions of members who share them with their groups. */
@Injectable()
export class LocationsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly realtime: GroupRealtimeService,
        private readonly rateLimit: RateLimitService,
        private readonly arrivals: ArrivalsService,
        private readonly events: EventEmitter2,
    ) {}

    /**
     * Stores the position and pushes it to every group the user shares with. Nothing is stored
     * when they share with no group; updates closer together than the minimum interval are dropped.
     * In an agency trip group a traveller's position goes to the agency's staff only.
     */
    async update(userId: string, dto: UpdateLocationDto) {
        const groups = await this.prisma.groupMember.findMany({
            where: { user_uuid: userId, sharing_enabled: true },
            select: { group_uuid: true, role: true, group: { select: { trip_uuid: true } } },
        });
        if (!groups.length) return { accepted: false, shared_with: 0 };
        if (!this.rateLimit.tryConsume(`location:${userId}`, 1, Limits.groups.locationMinIntervalMs)) return { accepted: false, shared_with: groups.length };

        const data = { lat: dto.lat, lng: dto.lng, accuracy: dto.accuracy ?? null, heading: dto.heading ?? null };
        const saved = await this.prisma.userLocation.upsert({ where: { user_uuid: userId }, create: { user_uuid: userId, ...data }, update: data });
        const event: LocationEventData = { user_id: userId, ...data, updated_at: saved.updated_at };
        const staffOnly: ListenerFilter = (l) => l.staff || l.userId === userId;
        const restricted = new Set(groups.filter((g) => g.group.trip_uuid && isTraveller(g.role)).map((g) => g.group_uuid));
        this.realtime.broadcastMany(
            groups.map((g) => g.group_uuid),
            GroupStreamEvents.LOCATION,
            event,
            (groupId) => (restricted.has(groupId) ? staffOnly : undefined),
        );
        if (restricted.size) {
            void this.arrivals.onLocation(userId, { lat: dto.lat, lng: dto.lng }, [...restricted]);
            this.events.emit(TripGroupEvents.TRAVELLER_LOCATION, { userId, point: { lat: dto.lat, lng: dto.lng }, groupIds: [...restricted] } satisfies TravellerLocationEvent);
        }
        return { accepted: true, shared_with: groups.length };
    }
}
