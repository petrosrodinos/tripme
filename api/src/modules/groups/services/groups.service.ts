import { ForbiddenException, Injectable, Logger, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OnEvent } from '@nestjs/event-emitter';
import { GroupInviteStatus, GroupRole, OrgRole, type GroupArrival, type GroupMeetingPoint, type GroupMember } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { Limits } from '@/shared/config/limits/limits.config';
import { ErrorCodes } from '@/shared/config/error-codes';
import { maskPhone } from '@/shared/utils/phone/phone.utils';
import { UserEvents, type UserDeletingEvent } from '@/modules/users/users.events';
import { GroupRealtimeService, type ListenerFilter } from './group-realtime.service';
import type { CreateGroupDto, UpdateGroupDto } from '../dto/group.dto';
import {
    GroupStreamEvents,
    InviteStreamEvents,
    type GroupDetail,
    type GroupInviteView,
    type GroupMemberView,
    type GroupSummary,
    type HeadcountView,
    type MeetingPointView,
    type RemovedReason,
    type TripRef,
} from '../interfaces/groups.interface';

type UserNameFields = { display_name: string | null; email: string };

/** Display name with a fallback to the part of the email before "@". */
export const nameOf = (u: UserNameFields | null | undefined): string | null => (u ? u.display_name?.trim() || u.email.split('@')[0] : null);

const MEMBER_INCLUDE = { user: { select: { display_name: true, email: true, phone: true, location: true } } } as const;
export const MEETING_POINT_INCLUDE = { set_by: { select: { id: true, display_name: true, email: true } } } as const;
const TRIP_INCLUDE = { include: { organization: { select: { id: true, name: true } } } } as const;

type MeetingPointRow = GroupMeetingPoint & { set_by: { id: string; display_name: string | null; email: string } | null };
type MemberRow = GroupMember & {
    user: UserNameFields & { phone: string | null; location: { lat: number; lng: number; accuracy: number | null; heading: number | null; updated_at: Date } | null };
};
type TripRow = { id: string; name: string; starts_on: Date; ends_on: Date; organization: { id: string; name: string } };

export const toMeetingPointView = (p: MeetingPointRow | null | undefined): MeetingPointView | null =>
    p
        ? {
              name: p.name,
              lat: p.lat,
              lng: p.lng,
              address: p.address,
              place_id: p.place_id,
              google_place_id: p.google_place_id,
              meet_at: p.meet_at,
              set_by: p.set_by ? { user_id: p.set_by.id, name: nameOf(p.set_by) ?? 'Traveller' } : null,
              updated_at: p.updated_at,
          }
        : null;

const toTripRef = (t: TripRow | null | undefined): TripRef | null =>
    t ? { id: t.id, name: t.name, starts_on: t.starts_on, ends_on: t.ends_on, organization: { id: t.organization.id, name: t.organization.name } } : null;

/** Travellers of a trip group (guides are not counted or hidden). */
export const isTraveller = (role: GroupRole) => role === GroupRole.MEMBER;

/**
 * Whether the caller gets the staff view of a trip group (every traveller, contact details, headcount).
 * Staff who are also a traveller in this very group see it like any traveller: only the guides and themselves.
 */
export const seesAsStaff = (a: Pick<GroupAccess, 'staffRole' | 'member'>) => !!a.staffRole && !(a.member && isTraveller(a.member.role));

/** How the caller reaches a group: as a member, as agency staff of its trip, or both. */
export interface GroupAccess {
    groupId: string;
    tripId: string | null;
    orgId: string | null;
    member: GroupMember | null;
    /** Role in the agency running the trip (trip groups only). */
    staffRole: OrgRole | null;
}

@Injectable()
export class GroupsService {
    private readonly logger = new Logger(GroupsService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly realtime: GroupRealtimeService,
        private readonly config: ConfigService,
    ) {}

    // ───────────── Access ─────────────

    /** Membership and agency role; 404 (not 403) for anyone else so group ids don't leak. */
    async access(groupId: string, userId: string): Promise<GroupAccess> {
        const group = await this.prisma.travelGroup.findUnique({
            where: { id: groupId },
            select: { id: true, trip_uuid: true, trip: { select: { org_uuid: true } }, members: { where: { user_uuid: userId } } },
        });
        if (!group) throw new NotFoundException('Group not found');
        const member = group.members[0] ?? null;
        let staffRole: OrgRole | null = null;
        if (group.trip) {
            const staff = await this.prisma.organizationMember.findUnique({ where: { org_uuid_user_uuid: { org_uuid: group.trip.org_uuid, user_uuid: userId } }, select: { role: true } });
            staffRole = staff?.role ?? null;
        }
        if (!member && !staffRole) throw new NotFoundException('Group not found');
        return { groupId: group.id, tripId: group.trip_uuid, orgId: group.trip?.org_uuid ?? null, member, staffRole };
    }

    /** The caller's membership; 404 for non-members (agency staff who aren't in the group included). */
    async assertMember(groupId: string, userId: string): Promise<GroupMember> {
        const member = await this.prisma.groupMember.findUnique({ where: { group_uuid_user_uuid: { group_uuid: groupId, user_uuid: userId } } });
        if (!member) throw new NotFoundException('Group not found');
        return member;
    }

    /** Invite / remove members, set the meeting point: agency staff for trip groups, the owner for travellers' own groups. */
    async assertManager(groupId: string, userId: string): Promise<GroupAccess> {
        const a = await this.access(groupId, userId);
        if (a.tripId) {
            if (!a.staffRole) throw new ForbiddenException({ message: "Only the agency's staff can do this", code: ErrorCodes.Groups.STAFF_ONLY });
        } else if (a.member?.role !== GroupRole.OWNER) {
            throw new ForbiddenException({ message: 'Only the group owner can do this', code: ErrorCodes.Groups.OWNER_ONLY });
        }
        return a;
    }

    /** Rename or delete: agency owners for trip groups, the owner for travellers' own groups. */
    async assertEditor(groupId: string, userId: string): Promise<GroupAccess> {
        const a = await this.access(groupId, userId);
        if (a.tripId) {
            if (a.staffRole !== OrgRole.OWNER) throw new ForbiddenException({ message: "Only the agency's owners can do this", code: ErrorCodes.Agencies.OWNER_ONLY });
        } else if (a.member?.role !== GroupRole.OWNER) {
            throw new ForbiddenException({ message: 'Only the group owner can do this', code: ErrorCodes.Groups.OWNER_ONLY });
        }
        return a;
    }

    async assertCanJoinAnother(userId: string) {
        // Groups a guide leads for an agency don't count: guides run many trips.
        const count = await this.prisma.groupMember.count({ where: { user_uuid: userId, NOT: { role: GroupRole.GUIDE } } });
        if (count >= Limits.groups.maxPerUser) {
            throw new UnprocessableEntityException({ message: `You can be in at most ${Limits.groups.maxPerUser} groups`, code: ErrorCodes.Groups.LIMIT_REACHED });
        }
    }

    /** Member limit: trip groups hold a coach-load of travellers, travellers' own groups fewer. */
    async maxMembers(groupId: string) {
        const g = await this.prisma.travelGroup.findUnique({ where: { id: groupId }, select: { trip_uuid: true } });
        return g?.trip_uuid ? Limits.agency.maxGroupMembers : Limits.groups.maxMembers;
    }

    // ───────────── Groups ─────────────

    async list(userId: string): Promise<GroupSummary[]> {
        const memberships = await this.prisma.groupMember.findMany({
            where: { user_uuid: userId },
            include: { group: { include: { members: { select: { sharing_enabled: true } }, trip: TRIP_INCLUDE } } },
            orderBy: { joined_at: 'desc' },
        });
        return memberships.map((m) => ({
            id: m.group.id,
            name: m.group.name,
            role: m.role,
            trip: toTripRef(m.group.trip),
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
        const a = await this.access(groupId, userId);
        const staff = seesAsStaff(a);
        const isTrip = !!a.tripId;
        const group = await this.prisma.travelGroup.findUniqueOrThrow({
            where: { id: groupId },
            include: {
                members: { include: MEMBER_INCLUDE, orderBy: { joined_at: 'asc' } },
                meeting_point: { include: MEETING_POINT_INCLUDE },
                trip: TRIP_INCLUDE,
                arrivals: true,
                invites: {
                    where: { status: 'PENDING', expires_at: { gt: new Date() } },
                    include: { invitee: { select: { display_name: true, email: true } }, inviter: { select: { display_name: true, email: true } } },
                    orderBy: { created_at: 'desc' },
                },
            },
        });
        const arrivals = new Map(group.arrivals.map((x) => [x.user_uuid, x]));
        // A traveller in a trip group sees the guides and themselves; staff and own-group members see everyone.
        const visible = isTrip && !staff ? group.members.filter((m) => !isTraveller(m.role) || m.user_uuid === userId) : group.members;
        const members = visible.map((m) => this.toMemberView(m, staff ? { contact: true, arrival: arrivals.get(m.user_uuid) ?? null } : {}));
        const showInvites = !isTrip || staff;
        const invites: GroupInviteView[] = showInvites
            ? group.invites.map((i) => ({
                  id: i.id,
                  phone: i.phone && !staff && i.inviter_uuid !== userId ? maskPhone(i.phone) : i.phone,
                  email: staff ? i.email : null,
                  name: i.name,
                  invitee_name: nameOf(i.invitee),
                  invited_by: nameOf(i.inviter),
                  status: i.status,
                  expires_at: i.expires_at,
                  created_at: i.created_at,
              }))
            : [];
        const can_manage = isTrip ? staff : a.member?.role === GroupRole.OWNER;
        return {
            id: group.id,
            name: group.name,
            role: a.member?.role ?? GroupRole.GUIDE,
            trip: toTripRef(group.trip),
            access: staff ? 'STAFF' : 'MEMBER',
            can_manage,
            can_edit: isTrip ? staff && a.staffRole === OrgRole.OWNER : a.member?.role === GroupRole.OWNER,
            sharing_enabled: a.member?.sharing_enabled ?? false,
            member_count: group.members.length,
            sharing_count: group.members.filter((m) => m.sharing_enabled).length,
            created_at: group.created_at,
            members,
            invites,
            meeting_point: toMeetingPointView(group.meeting_point),
            join_url: staff && group.join_token ? this.joinUrl(group.join_token) : null,
            headcount: isTrip && staff ? this.headcountOf(group.members, group.arrivals, group.meeting_point?.meet_at ?? null) : null,
        };
    }

    async rename(userId: string, groupId: string, dto: UpdateGroupDto) {
        await this.assertEditor(groupId, userId);
        const group = await this.prisma.travelGroup.update({ where: { id: groupId }, data: { name: dto.name } });
        this.realtime.broadcast(groupId, GroupStreamEvents.GROUP_UPDATED, { id: group.id, name: group.name });
        return this.get(userId, groupId);
    }

    async remove(userId: string, groupId: string) {
        await this.assertEditor(groupId, userId);
        await this.deleteGroups([groupId]);
        return { deleted: true };
    }

    /** Deletes groups (and with them everyone's sharing through them); used for one group, or a whole trip / agency. */
    async deleteGroups(groupIds: string[], reason: RemovedReason = 'deleted') {
        if (!groupIds.length) return;
        const sharers = await this.prisma.groupMember.findMany({ where: { group_uuid: { in: groupIds }, sharing_enabled: true }, select: { user_uuid: true } });
        const invited = await this.prisma.groupInvite.findMany({
            where: { group_uuid: { in: groupIds }, status: GroupInviteStatus.PENDING, NOT: { invitee_uuid: null } },
            select: { invitee_uuid: true },
        });
        await this.prisma.travelGroup.deleteMany({ where: { id: { in: groupIds } } });
        for (const id of groupIds) this.realtime.closeGroup(id, reason);
        this.realtime.notifyUsers(
            invited.map((i) => i.invitee_uuid),
            InviteStreamEvents.INVITES_UPDATED,
            {},
        );
        await this.clearLocationsIfNotSharing([...new Set(sharers.map((s) => s.user_uuid))]);
    }

    /** Leaving as owner hands ownership to the longest-standing member; the last one out deletes the group (not a trip group). */
    async leave(userId: string, groupId: string) {
        const me = await this.assertMember(groupId, userId);
        // Travellers stay in their trip group; the agency takes them out (and they can't rejoin without a new invite).
        if (isTraveller(me.role) && (await this.prisma.travelGroup.findUnique({ where: { id: groupId }, select: { trip_uuid: true } }))?.trip_uuid) {
            throw new ForbiddenException({ message: "You can't leave a trip group. Ask your agency if you need to be taken out.", code: ErrorCodes.Groups.TRIP_TRAVELLER_CANNOT_LEAVE });
        }
        await this.dropMember(groupId, me, 'left');
        return { left: true };
    }

    async removeMember(userId: string, groupId: string, memberUserId: string) {
        const me = await this.prisma.groupMember.findUnique({ where: { group_uuid_user_uuid: { group_uuid: groupId, user_uuid: userId } } });
        if (memberUserId === userId && me) return this.leave(userId, groupId);
        await this.assertManager(groupId, userId);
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

    /** Members (with visible locations), meeting point and headcount for the stream's first event. */
    async snapshot(userId: string, groupId: string) {
        const g = await this.get(userId, groupId);
        return { group: { id: g.id, name: g.name }, members: g.members, meeting_point: g.meeting_point, headcount: g.headcount };
    }

    /** Pushes one member's current state to everyone allowed to see it. */
    async broadcastMember(groupId: string, userId: string) {
        const member = await this.prisma.groupMember.findUnique({
            where: { group_uuid_user_uuid: { group_uuid: groupId, user_uuid: userId } },
            include: { ...MEMBER_INCLUDE, group: { select: { trip_uuid: true } } },
        });
        if (!member) return;
        const isTripTraveller = !!member.group.trip_uuid && isTraveller(member.role);
        const arrival = member.group.trip_uuid ? await this.prisma.groupArrival.findUnique({ where: { group_uuid_user_uuid: { group_uuid: groupId, user_uuid: userId } } }) : null;
        if (member.group.trip_uuid) {
            // Staff get contact details and the arrival; travellers only see guides (and themselves).
            this.realtime.broadcast(groupId, GroupStreamEvents.MEMBER_UPDATED, this.toMemberView(member, { contact: true, arrival }), (l) => l.staff);
            this.realtime.broadcast(groupId, GroupStreamEvents.MEMBER_UPDATED, this.toMemberView(member), (l) => !l.staff && (!isTripTraveller || l.userId === userId));
        } else {
            this.realtime.broadcast(groupId, GroupStreamEvents.MEMBER_UPDATED, this.toMemberView(member));
        }
    }

    /** Listener filter for events about one member: a trip traveller's are for staff and themselves only. */
    async visibilityOf(groupId: string, userId: string): Promise<ListenerFilter | undefined> {
        const m = await this.prisma.groupMember.findUnique({
            where: { group_uuid_user_uuid: { group_uuid: groupId, user_uuid: userId } },
            select: { role: true, group: { select: { trip_uuid: true } } },
        });
        if (!m?.group.trip_uuid || !isTraveller(m.role)) return undefined;
        return (l) => l.staff || l.userId === userId;
    }

    /** Deletes the last known position of users who no longer share with any group. */
    async clearLocationsIfNotSharing(userIds: string[]) {
        if (!userIds.length) return;
        const stillSharing = await this.prisma.groupMember.findMany({ where: { user_uuid: { in: userIds }, sharing_enabled: true }, select: { user_uuid: true }, distinct: ['user_uuid'] });
        const keep = new Set(stillSharing.map((s) => s.user_uuid));
        const clear = userIds.filter((id) => !keep.has(id));
        if (clear.length) await this.prisma.userLocation.deleteMany({ where: { user_uuid: { in: clear } } });
    }

    toMemberView(m: MemberRow, opts: { contact?: boolean; arrival?: GroupArrival | null } = {}): GroupMemberView {
        const loc = m.sharing_enabled ? m.user.location : null;
        const view: GroupMemberView = {
            user_id: m.user_uuid,
            name: nameOf(m.user) ?? 'Traveller',
            role: m.role,
            sharing_enabled: m.sharing_enabled,
            joined_at: m.joined_at,
            location: loc ? { lat: loc.lat, lng: loc.lng, accuracy: loc.accuracy, heading: loc.heading, updated_at: loc.updated_at } : null,
        };
        if (opts.contact) {
            view.phone = m.user.phone;
            view.email = m.user.email;
            view.arrival = opts.arrival ? { source: opts.arrival.source, arrived_at: opts.arrival.arrived_at } : null;
        }
        return view;
    }

    headcountOf(members: { user_uuid: string; role: GroupRole }[], arrivals: { user_uuid: string }[], meetAt: Date | null): HeadcountView {
        const travellers = new Set(members.filter((m) => isTraveller(m.role)).map((m) => m.user_uuid));
        return { meet_at: meetAt, here: arrivals.filter((x) => travellers.has(x.user_uuid)).length, total: travellers.size };
    }

    joinUrl(token: string) {
        const base = (this.config.get<string>('APP_URL') ?? '').replace(/\/$/, '');
        return `${base}/join/${token}`;
    }

    // ───────────── Internals ─────────────

    private async dropMember(groupId: string, member: GroupMember, reason: RemovedReason) {
        const group = await this.prisma.travelGroup.findUnique({ where: { id: groupId }, select: { trip_uuid: true } });
        const isTrip = !!group?.trip_uuid;
        const others = await this.prisma.groupMember.findMany({ where: { group_uuid: groupId, NOT: { id: member.id } }, orderBy: { joined_at: 'asc' } });
        if (!others.length && !isTrip) {
            // Last one out: the only listeners are the leaver's own.
            await this.deleteGroups([groupId], reason);
        } else {
            const handOver = !isTrip && member.role === GroupRole.OWNER ? others[0] : null;
            await this.prisma.$transaction(async (tx) => {
                await tx.groupMember.delete({ where: { id: member.id } });
                await tx.groupArrival.deleteMany({ where: { group_uuid: groupId, user_uuid: member.user_uuid } });
                if (handOver) await tx.groupMember.update({ where: { id: handOver.id }, data: { role: GroupRole.OWNER } });
            });
            this.realtime.disconnectUser(groupId, member.user_uuid, reason);
            this.realtime.broadcast(groupId, GroupStreamEvents.MEMBER_LEFT, { user_id: member.user_uuid });
            if (handOver) await this.broadcastMember(groupId, handOver.user_uuid);
        }
        if (member.sharing_enabled) await this.clearLocationsIfNotSharing([member.user_uuid]);
    }

    /** Takes a user out of groups (e.g. a guide who stops working for an agency leaves its trip groups). */
    async dropFromGroups(userId: string, groupIds: string[], reason: RemovedReason) {
        const memberships = await this.prisma.groupMember.findMany({ where: { user_uuid: userId, group_uuid: { in: groupIds } } });
        for (const m of memberships) await this.dropMember(m.group_uuid, m, reason);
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
