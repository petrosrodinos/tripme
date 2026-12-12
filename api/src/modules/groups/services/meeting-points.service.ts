import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ErrorCodes } from '@/shared/config/error-codes';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { NotificationsService } from '@/modules/notifications/notifications.service';
import { GroupsService, MEETING_POINT_INCLUDE, toMeetingPointView } from './groups.service';
import { GroupRealtimeService } from './group-realtime.service';
import { ArrivalsService } from './arrivals.service';
import type { SetMeetingPointDto } from '../dto/meeting-point.dto';
import { GroupStreamEvents, type MeetingPointView } from '../interfaces/groups.interface';

/**
 * A group's meeting point: any member can set one; only the member who set it can rename, move or
 * clear it (anyone can once that member has left). In an agency trip group only the agency's staff
 * manage it, and moving it starts the headcount over. Everyone sees it live and gets a push.
 */
@Injectable()
export class MeetingPointsService {
    private readonly logger = new Logger(MeetingPointsService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly groups: GroupsService,
        private readonly realtime: GroupRealtimeService,
        private readonly notifications: NotificationsService,
        private readonly arrivals: ArrivalsService,
    ) {}

    async set(userId: string, groupId: string, dto: SetMeetingPointDto): Promise<MeetingPointView> {
        const isTrip = await this.assertCanManage(groupId, userId);
        const previous = await this.prisma.groupMeetingPoint.findUnique({ where: { group_uuid: groupId }, select: { lat: true, lng: true } });
        const data = {
            meet_at: dto.meet_at ? new Date(dto.meet_at) : null,
            name: dto.name,
            lat: dto.lat,
            lng: dto.lng,
            address: dto.address ?? null,
            place_id: dto.place_id ?? null,
            google_place_id: dto.google_place_id ?? null,
            set_by_uuid: userId,
        };
        const row = await this.prisma.groupMeetingPoint.upsert({
            where: { group_uuid: groupId },
            create: { group_uuid: groupId, ...data },
            update: data,
            include: MEETING_POINT_INCLUDE,
        });
        const view = toMeetingPointView(row)!;
        this.realtime.broadcast(groupId, GroupStreamEvents.MEETING_POINT, { meeting_point: view });
        // A new place means a new headcount (a new time or name keeps who is already there).
        if (isTrip && (!previous || previous.lat !== row.lat || previous.lng !== row.lng)) await this.arrivals.reset(groupId);
        void this.notifyMembers(userId, groupId, view);
        return view;
    }

    async clear(userId: string, groupId: string) {
        const isTrip = await this.assertCanManage(groupId, userId);
        const res = await this.prisma.groupMeetingPoint.deleteMany({ where: { group_uuid: groupId } });
        if (!res.count) throw new NotFoundException('This group has no meeting point');
        this.realtime.broadcast(groupId, GroupStreamEvents.MEETING_POINT, { meeting_point: null });
        if (isTrip) await this.arrivals.reset(groupId);
        return { cleared: true };
    }

    /**
     * Trip groups: agency staff. Own groups: any member, but an existing meeting point belongs to
     * whoever set it while they're still in the group. Returns whether it is a trip group.
     */
    private async assertCanManage(groupId: string, userId: string): Promise<boolean> {
        const a = await this.groups.access(groupId, userId);
        if (a.tripId) {
            await this.groups.assertManager(groupId, userId);
            return true;
        }
        if (!a.member) throw new NotFoundException('Group not found');
        const point = await this.prisma.groupMeetingPoint.findUnique({ where: { group_uuid: groupId }, select: { set_by_uuid: true } });
        if (!point?.set_by_uuid || point.set_by_uuid === userId) return false;
        const creatorStillIn = await this.prisma.groupMember.findUnique({ where: { group_uuid_user_uuid: { group_uuid: groupId, user_uuid: point.set_by_uuid } }, select: { id: true } });
        if (creatorStillIn) {
            throw new ForbiddenException({ message: 'Only the person who set the meeting point can change or clear it', code: ErrorCodes.Groups.MEETING_POINT_CREATOR_ONLY });
        }
        return false;
    }

    /** Push to the other members' devices; one notification per group (a newer one replaces it). */
    private async notifyMembers(userId: string, groupId: string, point: MeetingPointView) {
        try {
            const group = await this.prisma.travelGroup.findUnique({
                where: { id: groupId },
                select: { name: true, members: { where: { NOT: { user_uuid: userId } }, select: { user: { select: { push_subscriptions: true } } } } },
            });
            if (!group) return;
            const who = point.set_by?.name ?? 'Someone';
            for (const m of group.members) {
                for (const s of m.user.push_subscriptions) {
                    await this.notifications.sendTo(s, {
                        title: `Meeting point · ${group.name}`,
                        body: `${who}: meet at ${point.name}${point.address ? ` (${point.address})` : ''}`,
                        url: `/groups/${groupId}`,
                        tag: `group-meeting-${groupId}`,
                    });
                }
            }
        } catch (e) {
            this.logger.warn(`Meeting point push failed: ${(e as Error).message}`);
        }
    }
}
