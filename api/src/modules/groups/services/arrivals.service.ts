import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ArrivalSource, GroupRole } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { ErrorCodes } from '@/shared/config/error-codes';
import { Limits } from '@/shared/config/limits/limits.config';
import { haversineMeters, type LatLng } from '@/shared/utils/geo/geo.utils';
import { GroupsService, isTraveller } from './groups.service';
import { GroupRealtimeService } from './group-realtime.service';
import { GroupStreamEvents, type HeadcountEvent } from '../interfaces/groups.interface';

/**
 * Headcount at a trip group's meeting point (§12.7): travellers sharing their location are counted
 * when they come within a short distance of it; guides tick anyone else by hand. The count starts
 * over whenever the meeting point is set, moved or cleared. Only agency staff see it.
 */
@Injectable()
export class ArrivalsService {
    private readonly logger = new Logger(ArrivalsService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly groups: GroupsService,
        private readonly realtime: GroupRealtimeService,
    ) {}

    /** A traveller's new position: counts them at the meeting point of each trip group they share it with. */
    async onLocation(userId: string, point: LatLng, groupIds: string[]) {
        try {
            const rows = await this.prisma.groupMember.findMany({
                where: { user_uuid: userId, group_uuid: { in: groupIds }, role: GroupRole.MEMBER, group: { trip_uuid: { not: null }, meeting_point: { isNot: null } } },
                select: { group_uuid: true, group: { select: { meeting_point: { select: { lat: true, lng: true } } } } },
            });
            for (const r of rows) {
                const meet = r.group.meeting_point;
                if (!meet || haversineMeters(point, meet) > Limits.agency.arrivalRadiusMeters) continue;
                const created = await this.prisma.groupArrival.createMany({ data: [{ group_uuid: r.group_uuid, user_uuid: userId, source: ArrivalSource.AUTO }], skipDuplicates: true });
                if (created.count) await this.emit(r.group_uuid, userId);
            }
        } catch (e) {
            this.logger.warn(`Arrival check failed: ${(e as Error).message}`);
        }
    }

    /** A guide ticks (or unticks) a traveller as at the meeting point. */
    async mark(staffId: string, groupId: string, travellerId: string, here: boolean) {
        const a = await this.groups.assertManager(groupId, staffId);
        if (!a.tripId) throw new BadRequestException({ message: 'Headcounts are for agency trip groups', code: ErrorCodes.Groups.TRIP_GROUP_ONLY });
        const member = await this.prisma.groupMember.findUnique({ where: { group_uuid_user_uuid: { group_uuid: groupId, user_uuid: travellerId } }, select: { role: true } });
        if (!member || !isTraveller(member.role)) throw new NotFoundException('Traveller not found');
        if (here) {
            await this.prisma.groupArrival.upsert({
                where: { group_uuid_user_uuid: { group_uuid: groupId, user_uuid: travellerId } },
                create: { group_uuid: groupId, user_uuid: travellerId, source: ArrivalSource.MANUAL, marked_by_uuid: staffId },
                update: { source: ArrivalSource.MANUAL, marked_by_uuid: staffId, arrived_at: new Date() },
            });
        } else {
            await this.prisma.groupArrival.deleteMany({ where: { group_uuid: groupId, user_uuid: travellerId } });
        }
        await this.emit(groupId, travellerId);
        return this.groups.get(staffId, groupId);
    }

    /** New (or no) meeting point: everyone has to arrive again. */
    async reset(groupId: string) {
        await this.prisma.groupArrival.deleteMany({ where: { group_uuid: groupId } });
        await this.emit(groupId);
    }

    private async emit(groupId: string, userId?: string) {
        const [members, arrivals, meeting] = await Promise.all([
            this.prisma.groupMember.findMany({ where: { group_uuid: groupId }, select: { user_uuid: true, role: true } }),
            this.prisma.groupArrival.findMany({ where: { group_uuid: groupId } }),
            this.prisma.groupMeetingPoint.findUnique({ where: { group_uuid: groupId }, select: { meet_at: true } }),
        ]);
        const arrival = userId ? (arrivals.find((x) => x.user_uuid === userId) ?? null) : undefined;
        const event: HeadcountEvent = {
            headcount: this.groups.headcountOf(members, arrivals, meeting?.meet_at ?? null),
            ...(userId ? { user_id: userId, arrival: arrival ? { source: arrival.source, arrived_at: arrival.arrived_at } : null } : {}),
        };
        this.realtime.broadcast(groupId, GroupStreamEvents.HEADCOUNT, event, (l) => l.staff);
    }
}
