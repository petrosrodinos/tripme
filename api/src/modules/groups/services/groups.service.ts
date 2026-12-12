import { ForbiddenException, Injectable, Logger, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { GroupInviteStatus, GroupRole, type GroupMeetingPoint, type GroupMember } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { Limits } from '@/shared/config/limits/limits.config';
import { ErrorCodes } from '@/shared/config/error-codes';
import { maskPhone } from '@/shared/utils/phone/phone.utils';
import { UserEvents, type UserDeletingEvent } from '@/modules/users/users.events';
import { GroupRealtimeService } from './group-realtime.service';
import type { CreateGroupDto, UpdateGroupDto } from '../dto/group.dto';
import {
    GroupStreamEvents,
    InviteStreamEvents,
    type GroupDetail,
    type GroupInviteView,
    type GroupMemberView,
    type GroupSummary,
    type MeetingPointView,
    type RemovedReason,
} from '../interfaces/groups.interface';

type UserNameFields = { display_name: string | null; email: string };

/** Display name with a fallback to the part of the email before "@". */
export const nameOf = (u: UserNameFields | null | undefined): string | null => (u ? u.display_name?.trim() || u.email.split('@')[0] : null);

const MEMBER_INCLUDE = { user: { select: { display_name: true, email: true, location: true } } } as const;
export const MEETING_POINT_INCLUDE = { set_by: { select: { id: true, display_name: true, email: true } } } as const;

type MeetingPointRow = GroupMeetingPoint & { set_by: { id: string; display_name: string | null; email: string } | null };

export const toMeetingPointView = (p: MeetingPointRow | null | undefined): MeetingPointView | null =>
    p
        ? {
              name: p.name,
              lat: p.lat,
              lng: p.lng,
              address: p.address,
              place_id: p.place_id,
              google_place_id: p.google_place_id,
              set_by: p.set_by ? { user_id: p.set_by.id, name: nameOf(p.set_by) ?? 'Traveller' } : null,
              updated_at: p.updated_at,
          }
        : null;

@Injectable()
export class GroupsService {
    private readonly logger = new Logger(GroupsService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly realtime: GroupRealtimeService,
    ) {}

    // ───────────── Access ─────────────

    /** The caller's membership; 404 (not 403) for non-members so group ids don't leak. */
    async assertMember(groupId: string, userId: string): Promise<GroupMember> {
        const member = await this.prisma.groupMember.findUnique({ where: { group_uuid_user_uuid: { group_uuid: groupId, user_uuid: userId } } });
        if (!member) throw new NotFoundException('Group not found');
        return member;
    }

    async assertOwner(groupId: string, userId: string): Promise<GroupMember> {
        const member = await this.assertMember(groupId, userId);
        if (member.role !== GroupRole.OWNER) throw new ForbiddenException({ message: 'Only the group owner can do this', code: ErrorCodes.Groups.OWNER_ONLY });
        return member;
    }

    async assertCanJoinAnother(userId: string) {
        const count = await this.prisma.groupMember.count({ where: { user_uuid: userId } });
        if (count >= Limits.groups.maxPerUser) {
            throw new UnprocessableEntityException({ message: `You can be in at most ${Limits.groups.maxPerUser} groups`, code: ErrorCodes.Groups.LIMIT_REACHED });
        }
    }

    // ───────────── Groups ─────────────

    async list(userId: string): Promise<GroupSummary[]> {
        const memberships = await this.prisma.groupMember.findMany({
            where: { user_uuid: userId },
            include: { group: { include: { members: { select: { sharing_enabled: true } } } } },
            orderBy: { joined_at: 'desc' },
        });
        return memberships.map((m) => ({
            id: m.group.id,
            name: m.group.name,
            role: m.role,
            sharing_enabled: m.sharing_enabled,
            member_count: m.group.members.length,
            sharing_count: m.group.members.filter((x) => x.sharing_enabled).length,
            created_at: m.group.created_at,
        }));
    }

    async create(userId: string, dto: CreateGroupDto) {
        await this.assertCanJoinAnother(userId);
        const group = await this.prisma.travelGroup.create({
            data: { name: dto.name, created_by_uuid: userId, members: { create: { user_uuid: userId, role: GroupRole.OWNER } } },
        });
        return this.get(userId, group.id);
    }

    async get(userId: string, groupId: string): Promise<GroupDetail> {
        const me = await this.assertMember(groupId, userId);
        const group = await this.prisma.travelGroup.findUniqueOrThrow({
            where: { id: groupId },
            include: {
                members: { include: MEMBER_INCLUDE, orderBy: { joined_at: 'asc' } },
                meeting_point: { include: MEETING_POINT_INCLUDE },
                invites: {
                    where: { status: 'PENDING', expires_at: { gt: new Date() } },
                    include: { invitee: { select: { display_name: true, email: true } }, inviter: { select: { display_name: true, email: true } } },
                    orderBy: { created_at: 'desc' },
                },
            },
        });
        const members = group.members.map((m) => this.toMemberView(m));
        const invites: GroupInviteView[] = group.invites.map((i) => ({
            id: i.id,
            phone: i.inviter_uuid === userId ? i.phone : maskPhone(i.phone),
            invitee_name: nameOf(i.invitee),
            invited_by: nameOf(i.inviter),
            status: i.status,
            expires_at: i.expires_at,
            created_at: i.created_at,
        }));
        return {
            id: group.id,
            name: group.name,
            role: me.role,
            sharing_enabled: me.sharing_enabled,
            member_count: members.length,
            sharing_count: members.filter((m) => m.sharing_enabled).length,
            created_at: group.created_at,
            members,
            invites,
            meeting_point: toMeetingPointView(group.meeting_point),
        };
    }

    async rename(userId: string, groupId: string, dto: UpdateGroupDto) {
        await this.assertOwner(groupId, userId);
        const group = await this.prisma.travelGroup.update({ where: { id: groupId }, data: { name: dto.name } });
        this.realtime.broadcast(groupId, GroupStreamEvents.GROUP_UPDATED, { id: group.id, name: group.name });
        return this.get(userId, groupId);
    }

    async remove(userId: string, groupId: string) {
        await this.assertOwner(groupId, userId);
        const sharers = await this.prisma.groupMember.findMany({ where: { group_uuid: groupId, sharing_enabled: true }, select: { user_uuid: true } });
        await this.deleteGroup(groupId);
        this.realtime.closeGroup(groupId);
        await this.clearLocationsIfNotSharing(sharers.map((s) => s.user_uuid));
        return { deleted: true };
    }

    /** Leaving as owner hands ownership to the longest-standing member; the last one out deletes the group. */
    async leave(userId: string, groupId: string) {
        const me = await this.assertMember(groupId, userId);
        await this.dropMember(groupId, me, 'left');
        return { left: true };
    }

    async removeMember(userId: string, groupId: string, memberUserId: string) {
        if (memberUserId === userId) return this.leave(userId, groupId);
        await this.assertOwner(groupId, userId);
        const member = await this.prisma.groupMember.findUnique({ where: { group_uuid_user_uuid: { group_uuid: groupId, user_uuid: memberUserId } } });
        if (!member) throw new NotFoundException('Member not found');
        await this.dropMember(groupId, member, 'removed');
        return this.get(userId, groupId);
    }

    async setSharing(userId: string, groupId: string, sharing: boolean) {
        await this.assertMember(groupId, userId);
        await this.prisma.groupMember.update({ where: { group_uuid_user_uuid: { group_uuid: groupId, user_uuid: userId } }, data: { sharing_enabled: sharing } });
        if (!sharing) await this.clearLocationsIfNotSharing([userId]);
        await this.broadcastMember(groupId, userId);
        return this.get(userId, groupId);
    }

    // ───────────── Realtime helpers ─────────────

    /** Members (with visible locations) for the stream's first event. */
    async snapshot(groupId: string) {
        const group = await this.prisma.travelGroup.findUniqueOrThrow({
            where: { id: groupId },
            include: { members: { include: MEMBER_INCLUDE, orderBy: { joined_at: 'asc' } }, meeting_point: { include: MEETING_POINT_INCLUDE } },
        });
        return { group: { id: group.id, name: group.name }, members: group.members.map((m) => this.toMemberView(m)), meeting_point: toMeetingPointView(group.meeting_point) };
    }

    /** Pushes one member's current state to everyone watching the group. */
    async broadcastMember(groupId: string, userId: string) {
        const member = await this.prisma.groupMember.findUnique({ where: { group_uuid_user_uuid: { group_uuid: groupId, user_uuid: userId } }, include: MEMBER_INCLUDE });
        if (member) this.realtime.broadcast(groupId, GroupStreamEvents.MEMBER_UPDATED, this.toMemberView(member));
    }

    /** Deletes the last known position of users who no longer share with any group. */
    async clearLocationsIfNotSharing(userIds: string[]) {
        if (!userIds.length) return;
        const stillSharing = await this.prisma.groupMember.findMany({ where: { user_uuid: { in: userIds }, sharing_enabled: true }, select: { user_uuid: true }, distinct: ['user_uuid'] });
        const keep = new Set(stillSharing.map((s) => s.user_uuid));
        const clear = userIds.filter((id) => !keep.has(id));
        if (clear.length) await this.prisma.userLocation.deleteMany({ where: { user_uuid: { in: clear } } });
    }

    toMemberView(m: GroupMember & { user: UserNameFields & { location: { lat: number; lng: number; accuracy: number | null; heading: number | null; updated_at: Date } | null } }): GroupMemberView {
        const loc = m.sharing_enabled ? m.user.location : null;
        return {
            user_id: m.user_uuid,
            name: nameOf(m.user) ?? 'Traveller',
            role: m.role,
            sharing_enabled: m.sharing_enabled,
            joined_at: m.joined_at,
            location: loc ? { lat: loc.lat, lng: loc.lng, accuracy: loc.accuracy, heading: loc.heading, updated_at: loc.updated_at } : null,
        };
    }

    // ───────────── Internals ─────────────

    /** Deletes a group; people it had invited see the invite disappear from their list. */
    private async deleteGroup(groupId: string) {
        const invited = await this.prisma.groupInvite.findMany({ where: { group_uuid: groupId, status: GroupInviteStatus.PENDING, NOT: { invitee_uuid: null } }, select: { invitee_uuid: true } });
        await this.prisma.travelGroup.delete({ where: { id: groupId } });
        this.realtime.notifyUsers(
            invited.map((i) => i.invitee_uuid),
            InviteStreamEvents.INVITES_UPDATED,
            {},
        );
    }

    private async dropMember(groupId: string, member: GroupMember, reason: RemovedReason) {
        const others = await this.prisma.groupMember.findMany({ where: { group_uuid: groupId, NOT: { id: member.id } }, orderBy: { joined_at: 'asc' } });
        if (!others.length) {
            await this.deleteGroup(groupId);
            // Last one out: the only listeners are the leaver's own.
            this.realtime.closeGroup(groupId, reason);
        } else {
            await this.prisma.$transaction(async (tx) => {
                await tx.groupMember.delete({ where: { id: member.id } });
                if (member.role === GroupRole.OWNER) await tx.groupMember.update({ where: { id: others[0].id }, data: { role: GroupRole.OWNER } });
            });
            this.realtime.disconnectUser(groupId, member.user_uuid, reason);
            this.realtime.broadcast(groupId, GroupStreamEvents.MEMBER_LEFT, { user_id: member.user_uuid });
            if (member.role === GroupRole.OWNER) await this.broadcastMember(groupId, others[0].user_uuid);
        }
        if (member.sharing_enabled) await this.clearLocationsIfNotSharing([member.user_uuid]);
    }

    /** Before an account is deleted: hand over (or delete) the groups it owns. */
    @OnEvent(UserEvents.DELETING, { promisify: true })
    async onUserDeleting({ userId }: UserDeletingEvent) {
        const memberships = await this.prisma.groupMember.findMany({ where: { user_uuid: userId } });
        for (const m of memberships) {
            try {
                await this.dropMember(m.group_uuid, m, 'left');
            } catch (e) {
                this.logger.warn(`Account deletion: could not leave group ${m.group_uuid}: ${(e as Error).message}`);
            }
        }
    }
}
