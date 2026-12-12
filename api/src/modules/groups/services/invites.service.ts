import { randomBytes } from 'node:crypto';
import { BadRequestException, ConflictException, ForbiddenException, GoneException, Injectable, Logger, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';
import { GroupInviteStatus, GroupRole, type GroupInvite } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { NotificationsService } from '@/modules/notifications/notifications.service';
import { UserEvents, type UserPhoneSetEvent } from '@/modules/users/users.events';
import { RateLimitService } from '@/shared/services/rate-limit/rate-limit.service';
import { Limits } from '@/shared/config/limits/limits.config';
import { ErrorCodes } from '@/shared/config/error-codes';
import { GroupsService, nameOf } from './groups.service';
import { GroupRealtimeService } from './group-realtime.service';
import type { AcceptInviteDto } from '../dto/group.dto';
import type { CreateInviteDto } from '../dto/invite.dto';
import { GroupStreamEvents, InviteStreamEvents, type InviteDelivery, type InvitePreview, type InvitesUpdatedEvent, type MyInviteView } from '../interfaces/groups.interface';

const HOUR = 60 * 60 * 1000;

@Injectable()
export class InvitesService {
    private readonly logger = new Logger(InvitesService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly groups: GroupsService,
        private readonly notifications: NotificationsService,
        private readonly rateLimit: RateLimitService,
        private readonly config: ConfigService,
        private readonly realtime: GroupRealtimeService,
    ) {}

    /**
     * Invites a phone number. A registered user with that phone gets it in the app (and a push);
     * otherwise it waits for whoever signs up with / adds that phone. Either way a join link is returned.
     */
    async create(userId: string, groupId: string, dto: CreateInviteDto) {
        await this.groups.assertMember(groupId, userId);
        // Also slows down probing which numbers have accounts.
        this.rateLimit.consume(`group-invite:${userId}`, Limits.groups.invitesPerHour, HOUR, 'You have sent a lot of invites — try again in a while.');

        const memberCount = await this.prisma.groupMember.count({ where: { group_uuid: groupId } });
        if (memberCount >= Limits.groups.maxMembers) {
            throw new UnprocessableEntityException({ message: `A group can have at most ${Limits.groups.maxMembers} members`, code: ErrorCodes.Groups.MEMBER_LIMIT_REACHED });
        }

        const target = await this.prisma.user.findUnique({ where: { phone: dto.phone }, select: { id: true } });
        if (target?.id === userId) throw new BadRequestException({ message: "That's your own number", code: ErrorCodes.Groups.CANNOT_INVITE_SELF });
        if (target) {
            const already = await this.prisma.groupMember.findUnique({ where: { group_uuid_user_uuid: { group_uuid: groupId, user_uuid: target.id } } });
            if (already) throw new ConflictException({ message: 'This person is already in the group', code: ErrorCodes.Groups.ALREADY_MEMBER });
        }

        const expires_at = new Date(Date.now() + Limits.groups.inviteTtlMs);
        const existing = await this.prisma.groupInvite.findFirst({ where: { group_uuid: groupId, phone: dto.phone, status: GroupInviteStatus.PENDING, expires_at: { gt: new Date() } } });
        const invite = existing
            ? await this.prisma.groupInvite.update({ where: { id: existing.id }, data: { expires_at, invitee_uuid: target?.id ?? null } })
            : await this.prisma.groupInvite.create({ data: { group_uuid: groupId, inviter_uuid: userId, phone: dto.phone, invitee_uuid: target?.id ?? null, token: newToken(), expires_at } });

        if (target && !existing) void this.notifyInvitee(invite);
        this.invitesChanged(groupId);
        // A re-invite that moved to a new phone owner takes it off the previous one's list.
        if (existing?.invitee_uuid && existing.invitee_uuid !== target?.id) this.myInvitesChanged([existing.invitee_uuid]);
        if (target) void this.tellInvitee(target.id, groupId, userId, !existing);

        const delivered: InviteDelivery = target ? 'in_app' : 'link_only';
        return { invite: { id: invite.id, phone: invite.phone, expires_at: invite.expires_at }, delivered, share_url: this.shareUrl(invite.token) };
    }

    async revoke(userId: string, groupId: string, inviteId: string) {
        const me = await this.groups.assertMember(groupId, userId);
        const invite = await this.prisma.groupInvite.findFirst({ where: { id: inviteId, group_uuid: groupId, status: GroupInviteStatus.PENDING } });
        if (!invite) throw new NotFoundException('Invite not found');
        if (invite.inviter_uuid !== userId && me.role !== GroupRole.OWNER)
            throw new ForbiddenException({ message: 'Only the owner or the person who sent it can cancel an invite', code: ErrorCodes.Groups.OWNER_ONLY });
        await this.prisma.groupInvite.update({ where: { id: invite.id }, data: { status: GroupInviteStatus.REVOKED, responded_at: new Date() } });
        this.invitesChanged(groupId);
        this.myInvitesChanged([invite.invitee_uuid]);
        return this.groups.get(userId, groupId);
    }

    /** Join link for an invite (any member can re-share it while it's pending). */
    async link(userId: string, groupId: string, inviteId: string) {
        await this.groups.assertMember(groupId, userId);
        const invite = await this.prisma.groupInvite.findFirst({ where: { id: inviteId, group_uuid: groupId, status: GroupInviteStatus.PENDING, expires_at: { gt: new Date() } } });
        if (!invite) throw new NotFoundException('Invite not found');
        return { share_url: this.shareUrl(invite.token) };
    }

    /** Pending invites addressed to the user (by their phone). */
    async mine(userId: string): Promise<MyInviteView[]> {
        const invites = await this.prisma.groupInvite.findMany({
            where: { invitee_uuid: userId, status: GroupInviteStatus.PENDING, expires_at: { gt: new Date() } },
            include: { group: { include: { _count: { select: { members: true } } } }, inviter: { select: { display_name: true, email: true } } },
            orderBy: { created_at: 'desc' },
        });
        return invites.map((i) => ({
            id: i.id,
            group: { id: i.group.id, name: i.group.name, member_count: i.group._count.members },
            invited_by: nameOf(i.inviter),
            expires_at: i.expires_at,
            created_at: i.created_at,
        }));
    }

    async preview(userId: string, token: string): Promise<InvitePreview> {
        const invite = await this.findOpenByToken(token);
        const [memberCount, member, inviter] = await Promise.all([
            this.prisma.groupMember.count({ where: { group_uuid: invite.group_uuid } }),
            this.prisma.groupMember.findUnique({ where: { group_uuid_user_uuid: { group_uuid: invite.group_uuid, user_uuid: userId } } }),
            invite.inviter_uuid ? this.prisma.user.findUnique({ where: { id: invite.inviter_uuid }, select: { display_name: true, email: true } }) : null,
        ]);
        const group = await this.prisma.travelGroup.findUniqueOrThrow({ where: { id: invite.group_uuid }, select: { id: true, name: true } });
        return { group: { ...group, member_count: memberCount }, invited_by: nameOf(inviter), expires_at: invite.expires_at, already_member: !!member };
    }

    async accept(userId: string, inviteId: string, dto: AcceptInviteDto) {
        const invite = await this.prisma.groupInvite.findFirst({ where: { id: inviteId, invitee_uuid: userId } });
        return this.join(userId, this.assertOpen(invite), dto);
    }

    /** Join links work for whoever opens them while the invite is pending; they are single-use. */
    async acceptByToken(userId: string, token: string, dto: AcceptInviteDto) {
        return this.join(userId, await this.findOpenByToken(token), dto);
    }

    async decline(userId: string, inviteId: string) {
        const invite = this.assertOpen(await this.prisma.groupInvite.findFirst({ where: { id: inviteId, invitee_uuid: userId } }));
        await this.prisma.groupInvite.update({ where: { id: invite.id }, data: { status: GroupInviteStatus.DECLINED, responded_at: new Date() } });
        this.invitesChanged(invite.group_uuid);
        this.myInvitesChanged([userId]);
        return { declined: true };
    }

    /** Invites sent to a phone before its owner had an account (or had added the phone) now reach them. */
    @OnEvent(UserEvents.PHONE_SET, { async: true, promisify: true })
    async linkPendingInvites({ userId, phone }: UserPhoneSetEvent) {
        try {
            const res = await this.prisma.groupInvite.updateMany({
                where: { phone, status: GroupInviteStatus.PENDING, expires_at: { gt: new Date() }, OR: [{ invitee_uuid: null }, { NOT: { invitee_uuid: userId } }] },
                data: { invitee_uuid: userId },
            });
            if (res.count) {
                this.logger.log(`Linked ${res.count} pending group invite(s) to a user who added their phone`);
                this.myInvitesChanged([userId]);
            }
        } catch (e) {
            this.logger.warn(`Could not link pending invites: ${(e as Error).message}`);
        }
    }

    // ───────────── Internals ─────────────

    /** Members with the group open refresh its "Waiting to join" list. */
    private invitesChanged(groupId: string) {
        this.realtime.broadcast(groupId, GroupStreamEvents.INVITES_UPDATED, { group_id: groupId });
    }

    /** The user's open apps refresh their invite list (and the badge). */
    private myInvitesChanged(userIds: (string | null)[], data: InvitesUpdatedEvent = {}) {
        this.realtime.notifyUsers(userIds, InviteStreamEvents.INVITES_UPDATED, data);
    }

    /** Live update for the invitee; a first-time invite also carries who sent it, for an in-app heads-up. */
    private async tellInvitee(inviteeId: string, groupId: string, inviterId: string, isNew: boolean) {
        if (!isNew) return this.myInvitesChanged([inviteeId]);
        try {
            const [group, inviter] = await Promise.all([
                this.prisma.travelGroup.findUnique({ where: { id: groupId }, select: { name: true } }),
                this.prisma.user.findUnique({ where: { id: inviterId }, select: { display_name: true, email: true } }),
            ]);
            this.myInvitesChanged([inviteeId], group ? { received: { group_name: group.name, invited_by: nameOf(inviter) } } : {});
        } catch {
            this.myInvitesChanged([inviteeId]);
        }
    }

    private async join(userId: string, invite: GroupInvite, dto: AcceptInviteDto) {
        const groupId = invite.group_uuid;
        const existing = await this.prisma.groupMember.findUnique({ where: { group_uuid_user_uuid: { group_uuid: groupId, user_uuid: userId } } });
        if (existing) {
            await this.closeInvitesFor(groupId, userId, invite.id);
            return { group_id: groupId, already_member: true };
        }
        await this.groups.assertCanJoinAnother(userId);
        const count = await this.prisma.groupMember.count({ where: { group_uuid: groupId } });
        if (count >= Limits.groups.maxMembers) {
            throw new UnprocessableEntityException({ message: `This group is full (${Limits.groups.maxMembers} members)`, code: ErrorCodes.Groups.MEMBER_LIMIT_REACHED });
        }
        await this.prisma.$transaction(async (tx) => {
            // Conditional update: two people racing on one link — only the first one gets in.
            const claimed = await tx.groupInvite.updateMany({
                where: { id: invite.id, status: GroupInviteStatus.PENDING },
                data: { status: GroupInviteStatus.ACCEPTED, invitee_uuid: userId, responded_at: new Date() },
            });
            if (!claimed.count) throw new GoneException({ message: 'This invite has already been used', code: ErrorCodes.Groups.INVITE_INVALID });
            await tx.groupMember.create({ data: { group_uuid: groupId, user_uuid: userId, role: GroupRole.MEMBER, sharing_enabled: !!dto.sharing_enabled } });
        });
        await this.closeInvitesFor(groupId, userId, invite.id);
        this.myInvitesChanged([userId]);
        await this.groups.broadcastMember(groupId, userId);
        return { group_id: groupId, already_member: false };
    }

    /** Other pending invites of this user to the same group are settled by joining. */
    private closeInvitesFor(groupId: string, userId: string, exceptId: string) {
        return this.prisma.groupInvite.updateMany({
            where: { group_uuid: groupId, invitee_uuid: userId, status: GroupInviteStatus.PENDING, NOT: { id: exceptId } },
            data: { status: GroupInviteStatus.ACCEPTED, responded_at: new Date() },
        });
    }

    private async findOpenByToken(token: string) {
        if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) throw new NotFoundException({ message: 'This invite link is not valid', code: ErrorCodes.Groups.INVITE_INVALID });
        return this.assertOpen(await this.prisma.groupInvite.findUnique({ where: { token } }));
    }

    private assertOpen(invite: GroupInvite | null): GroupInvite {
        if (!invite) throw new NotFoundException({ message: 'This invite was not found', code: ErrorCodes.Groups.INVITE_INVALID });
        if (invite.status !== GroupInviteStatus.PENDING || invite.expires_at <= new Date()) {
            const message = invite.status === GroupInviteStatus.ACCEPTED ? 'This invite has already been used' : 'This invite has expired or was cancelled';
            throw new GoneException({ message, code: ErrorCodes.Groups.INVITE_INVALID });
        }
        return invite;
    }

    private async notifyInvitee(invite: GroupInvite) {
        try {
            if (!invite.invitee_uuid) return;
            const [group, inviter, subs] = await Promise.all([
                this.prisma.travelGroup.findUnique({ where: { id: invite.group_uuid }, select: { name: true } }),
                invite.inviter_uuid ? this.prisma.user.findUnique({ where: { id: invite.inviter_uuid }, select: { display_name: true, email: true } }) : null,
                this.prisma.pushSubscription.findMany({ where: { user_uuid: invite.invitee_uuid } }),
            ]);
            const who = nameOf(inviter) ?? 'Someone';
            for (const s of subs) {
                await this.notifications.sendTo(s, {
                    title: 'Group invite',
                    body: `${who} invited you to “${group?.name ?? 'a group'}” on TripMe`,
                    url: `/groups?invite=${invite.id}`,
                    tag: `group-invite-${invite.id}`,
                });
            }
        } catch (e) {
            this.logger.warn(`Invite push failed: ${(e as Error).message}`);
        }
    }

    private shareUrl(token: string) {
        const base = (this.config.get<string>('APP_URL') ?? '').replace(/\/$/, '');
        return `${base}/join/${token}`;
    }
}

const newToken = () => randomBytes(24).toString('base64url');
