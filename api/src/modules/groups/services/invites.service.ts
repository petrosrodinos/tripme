import { randomBytes } from 'node:crypto';
import { BadRequestException, ConflictException, ForbiddenException, GoneException, HttpException, Injectable, Logger, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { isEmail } from 'class-validator';
import { GroupInviteStatus, GroupRole, type GroupInvite } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { NotificationsService } from '@/modules/notifications/notifications.service';
import { UserEvents, type UserPhoneSetEvent } from '@/modules/users/users.events';
import { ResendMailService } from '@/integrations/notifications/resend/services/mail.service';
import { EmailConfig } from '@/shared/constants/email';
import { RateLimitService } from '@/shared/services/rate-limit/rate-limit.service';
import { Limits } from '@/shared/config/limits/limits.config';
import { ErrorCodes } from '@/shared/config/error-codes';
import { E164_REGEX, normalizePhone } from '@/shared/utils/phone/phone.utils';
import { GroupsService, nameOf, type GroupAccess } from './groups.service';
import { GroupRealtimeService } from './group-realtime.service';
import { TripGroupEvents, type TravellerInvitedEvent, type TravellerJoinedEvent } from '../groups.events';
import type { AcceptInviteDto } from '../dto/group.dto';
import type { BulkInviteRowDto, CreateInviteDto } from '../dto/invite.dto';
import { GroupStreamEvents, InviteStreamEvents, type BulkInviteRowResult, type InviteDelivery, type InvitePreview, type InvitesUpdatedEvent, type MyInviteView } from '../interfaces/groups.interface';

const HOUR = 60 * 60 * 1000;
const TOKEN_REGEX = /^[A-Za-z0-9_-]{20,64}$/;

interface InviteTarget {
    phone?: string;
    email?: string;
    name?: string;
}

/** What a join link points at: one person's invite (single use) or a trip group's own link (any number of people). */
type Resolved = { kind: 'invite'; invite: GroupInvite; groupId: string } | { kind: 'group'; groupId: string };

@Injectable()
export class InvitesService {
    private readonly logger = new Logger(InvitesService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly groups: GroupsService,
        private readonly notifications: NotificationsService,
        private readonly rateLimit: RateLimitService,
        private readonly realtime: GroupRealtimeService,
        private readonly mail: ResendMailService,
        private readonly events: EventEmitter2,
    ) {}

    /**
     * Invites a phone number and/or (agency trip groups) an email. A registered user with that phone
     * or email gets it in the app (and a push); an email gets the join link; otherwise the invite waits
     * for whoever signs up with / adds that phone. Either way a join link is returned.
     */
    async create(userId: string, groupId: string, dto: CreateInviteDto) {
        const a = await this.assertCanInvite(groupId, userId);
        this.consumeInviteQuota(userId, a, 1);
        return this.createOne(userId, a, dto);
    }

    /** Agency CSV import: one invite per row; a bad row is reported and skipped. */
    async createMany(userId: string, groupId: string, rows: BulkInviteRowDto[]) {
        const a = await this.groups.assertManager(groupId, userId);
        if (!a.tripId) throw new BadRequestException({ message: 'Importing travellers is for agency trip groups', code: ErrorCodes.Groups.TRIP_GROUP_ONLY });
        this.consumeInviteQuota(userId, a, rows.length);
        const results: BulkInviteRowResult[] = [];
        for (const [index, row] of rows.entries()) {
            const target = parseRow(row);
            if ('error' in target) {
                results.push({ index, ok: false, error: target.error });
                continue;
            }
            try {
                const r = await this.createOne(userId, a, target);
                results.push({ index, ok: true, delivered: r.delivered, email_sent: r.email_sent });
            } catch (e) {
                results.push({ index, ok: false, error: e instanceof HttpException ? errorMessage(e) : 'Could not invite' });
            }
        }
        return { results, created: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length };
    }

    async revoke(userId: string, groupId: string, inviteId: string) {
        const a = await this.groups.access(groupId, userId);
        const invite = await this.prisma.groupInvite.findFirst({ where: { id: inviteId, group_uuid: groupId, status: GroupInviteStatus.PENDING } });
        if (!invite) throw new NotFoundException('Invite not found');
        if (a.tripId) await this.groups.assertManager(groupId, userId);
        else if (!a.member || (invite.inviter_uuid !== userId && a.member.role !== GroupRole.OWNER))
            throw new ForbiddenException({ message: 'Only the owner or the person who sent it can cancel an invite', code: ErrorCodes.Groups.OWNER_ONLY });
        await this.prisma.groupInvite.update({ where: { id: invite.id }, data: { status: GroupInviteStatus.REVOKED, responded_at: new Date() } });
        this.invitesChanged(groupId);
        this.myInvitesChanged([invite.invitee_uuid]);
        return this.groups.get(userId, groupId);
    }

    /** Join link for an invite (any member of an own group, agency staff of a trip group, while it's pending). */
    async link(userId: string, groupId: string, inviteId: string) {
        await this.assertCanInvite(groupId, userId);
        const invite = await this.prisma.groupInvite.findFirst({ where: { id: inviteId, group_uuid: groupId, status: GroupInviteStatus.PENDING, expires_at: { gt: new Date() } } });
        if (!invite) throw new NotFoundException('Invite not found');
        return { share_url: this.groups.joinUrl(invite.token) };
    }

    // ───────────── Trip group join link ─────────────

    /** Turns on (or replaces) a trip group's own join link; the previous link stops working. */
    async enableJoinLink(userId: string, groupId: string) {
        const a = await this.groups.assertManager(groupId, userId);
        if (!a.tripId) throw new BadRequestException({ message: 'Group join links are for agency trip groups', code: ErrorCodes.Groups.TRIP_GROUP_ONLY });
        const group = await this.prisma.travelGroup.update({ where: { id: groupId }, data: { join_token: newToken() } });
        return { join_url: this.groups.joinUrl(group.join_token!) };
    }

    async disableJoinLink(userId: string, groupId: string) {
        await this.groups.assertManager(groupId, userId);
        await this.prisma.travelGroup.update({ where: { id: groupId }, data: { join_token: null } });
        return { join_url: null };
    }

    // ───────────── The invitee's side ─────────────

    /** Pending invites addressed to the user (by their phone or email). */
    async mine(userId: string): Promise<MyInviteView[]> {
        const invites = await this.prisma.groupInvite.findMany({
            where: { invitee_uuid: userId, status: GroupInviteStatus.PENDING, expires_at: { gt: new Date() } },
            include: {
                group: { include: { _count: { select: { members: true } }, trip: { select: { name: true, organization: { select: { name: true } } } } } },
                inviter: { select: { display_name: true, email: true } },
            },
            orderBy: { created_at: 'desc' },
        });
        return invites.map((i) => ({
            id: i.id,
            group: { id: i.group.id, name: i.group.name, member_count: i.group._count.members },
            trip: i.group.trip ? { name: i.group.trip.name, organization_name: i.group.trip.organization.name } : null,
            invited_by: i.group.trip ? i.group.trip.organization.name : nameOf(i.inviter),
            expires_at: i.expires_at,
            created_at: i.created_at,
        }));
    }

    /** `userId` is null for the public preview (the link opened before signing in or up). */
    async preview(userId: string | null, token: string): Promise<InvitePreview> {
        const target = await this.resolveToken(token);
        const groupId = target.groupId;
        const invite = target.kind === 'invite' ? target.invite : null;
        const [memberCount, member, inviter, group] = await Promise.all([
            this.prisma.groupMember.count({ where: { group_uuid: groupId } }),
            userId ? this.prisma.groupMember.findUnique({ where: { group_uuid_user_uuid: { group_uuid: groupId, user_uuid: userId } } }) : null,
            invite?.inviter_uuid ? this.prisma.user.findUnique({ where: { id: invite.inviter_uuid }, select: { display_name: true, email: true } }) : null,
            this.prisma.travelGroup.findUniqueOrThrow({ where: { id: groupId }, select: { id: true, name: true, trip: { select: { name: true, organization: { select: { name: true } } } } } }),
        ]);
        const trip = group.trip ? { name: group.trip.name, organization_name: group.trip.organization.name } : null;
        const existing_account = invite ? await this.existingAccount(invite) : null;
        return {
            group: { id: group.id, name: group.name, member_count: memberCount },
            trip,
            invited_by: trip ? trip.organization_name : nameOf(inviter),
            expires_at: invite?.expires_at ?? new Date(Date.now() + Limits.groups.inviteTtlMs),
            already_member: !!member,
            email: invite?.email ?? null,
            phone: invite?.phone ?? null,
            existing_account,
        };
    }

    async accept(userId: string, inviteId: string, dto: AcceptInviteDto) {
        const invite = this.assertOpen(await this.prisma.groupInvite.findFirst({ where: { id: inviteId, invitee_uuid: userId } }));
        return this.join(userId, invite.group_uuid, dto, invite);
    }

    /** Invite links are single-use; a trip group's own link works for anyone while it is on. */
    async acceptByToken(userId: string, token: string, dto: AcceptInviteDto) {
        const target = await this.resolveToken(token);
        return this.join(userId, target.groupId, dto, target.kind === 'invite' ? target.invite : null);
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

    /**
     * The account an invite's email or phone already belongs to, so sign-up can send its holder to sign-in
     * and say which of the two matched (an email match wins). `hint` is the account's email, masked.
     */
    private async existingAccount(invite: GroupInvite): Promise<InvitePreview['existing_account']> {
        const byEmail = invite.email ? await this.prisma.user.findFirst({ where: { email: { equals: invite.email, mode: 'insensitive' } }, select: { email: true } }) : null;
        if (byEmail) return { matched_on: 'email', hint: maskEmail(byEmail.email) };
        const byPhone = invite.phone ? await this.prisma.user.findUnique({ where: { phone: invite.phone }, select: { email: true } }) : null;
        return byPhone ? { matched_on: 'phone', hint: maskEmail(byPhone.email) } : null;
    }

    /** Own groups: any member invites (by phone). Trip groups: agency staff only. */
    private async assertCanInvite(groupId: string, userId: string): Promise<GroupAccess> {
        const a = await this.groups.access(groupId, userId);
        if (a.tripId) return this.groups.assertManager(groupId, userId);
        if (!a.member) throw new NotFoundException('Group not found');
        return a;
    }

    /** Also slows down probing which numbers have accounts; agencies invite whole coaches at once. */
    private consumeInviteQuota(userId: string, a: GroupAccess, count: number) {
        const [key, limit] = a.tripId ? [`agency-invite:${userId}`, Limits.agency.invitesPerHour] : [`group-invite:${userId}`, Limits.groups.invitesPerHour];
        this.rateLimit.consume(key, limit, HOUR, 'You have sent a lot of invites — try again in a while.', count);
    }

    private async createOne(userId: string, a: GroupAccess, target: InviteTarget) {
        const groupId = a.groupId;
        const isTrip = !!a.tripId;
        const phone = target.phone;
        const email = isTrip ? target.email : undefined;
        if (!phone && !email) {
            throw new BadRequestException({ message: isTrip ? 'Enter a phone number or an email' : 'Enter a phone number', code: ErrorCodes.Groups.INVITE_CONTACT_REQUIRED });
        }

        const max = await this.groups.maxMembers(groupId);
        const memberCount = await this.prisma.groupMember.count({ where: { group_uuid: groupId } });
        if (memberCount >= max) throw new UnprocessableEntityException({ message: `A group can have at most ${max} members`, code: ErrorCodes.Groups.MEMBER_LIMIT_REACHED });

        const targetUser =
            (phone ? await this.prisma.user.findUnique({ where: { phone }, select: { id: true } }) : null) ??
            (email ? await this.prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } }, select: { id: true } }) : null);
        if (targetUser?.id === userId) throw new BadRequestException({ message: "That's you", code: ErrorCodes.Groups.CANNOT_INVITE_SELF });
        if (targetUser) {
            const already = await this.prisma.groupMember.findUnique({ where: { group_uuid_user_uuid: { group_uuid: groupId, user_uuid: targetUser.id } } });
            if (already) throw new ConflictException({ message: 'This person is already in the group', code: ErrorCodes.Groups.ALREADY_MEMBER });
        }

        const expires_at = new Date(Date.now() + (isTrip ? tripInviteTtl() : Limits.groups.inviteTtlMs));
        const existing = await this.prisma.groupInvite.findFirst({
            where: { group_uuid: groupId, status: GroupInviteStatus.PENDING, expires_at: { gt: new Date() }, ...(phone ? { phone } : { email }) },
        });
        const data = { expires_at, invitee_uuid: targetUser?.id ?? null, ...(email ? { email } : {}), ...(target.name ? { name: target.name } : {}) };
        const invite = existing
            ? await this.prisma.groupInvite.update({ where: { id: existing.id }, data })
            : await this.prisma.groupInvite.create({ data: { group_uuid: groupId, inviter_uuid: userId, phone: phone ?? null, token: newToken(), ...data } });

        if (targetUser && !existing) void this.notifyInvitee(invite);
        this.invitesChanged(groupId);
        // A re-invite that moved to a new account takes it off the previous one's list.
        if (existing?.invitee_uuid && existing.invitee_uuid !== targetUser?.id) this.myInvitesChanged([existing.invitee_uuid]);
        if (targetUser) void this.tellInvitee(targetUser.id, groupId, userId, !existing);
        const email_sent = email ? await this.emailInvite(invite, email, target.name) : false;
        if (a.tripId && a.orgId) {
            const ev: TravellerInvitedEvent = { orgId: a.orgId, tripId: a.tripId, groupId, email, phone, name: target.name, userId: targetUser?.id };
            this.events.emit(TripGroupEvents.TRAVELLER_INVITED, ev);
        }

        const delivered: InviteDelivery = targetUser ? 'in_app' : 'link_only';
        return { invite: { id: invite.id, phone: invite.phone, email: invite.email, expires_at: invite.expires_at }, delivered, email_sent, share_url: this.groups.joinUrl(invite.token) };
    }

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
                this.prisma.travelGroup.findUnique({ where: { id: groupId }, select: { name: true, trip: { select: { organization: { select: { name: true } } } } } }),
                this.prisma.user.findUnique({ where: { id: inviterId }, select: { display_name: true, email: true } }),
            ]);
            const by = group?.trip ? group.trip.organization.name : nameOf(inviter);
            this.myInvitesChanged([inviteeId], group ? { received: { group_name: group.name, invited_by: by } } : {});
        } catch {
            this.myInvitesChanged([inviteeId]);
        }
    }

    private async join(userId: string, groupId: string, dto: AcceptInviteDto, invite: GroupInvite | null) {
        const existing = await this.prisma.groupMember.findUnique({ where: { group_uuid_user_uuid: { group_uuid: groupId, user_uuid: userId } } });
        if (existing) {
            await this.closeInvitesFor(groupId, userId, invite?.id);
            return { group_id: groupId, already_member: true };
        }
        await this.groups.assertCanJoinAnother(userId);
        const max = await this.groups.maxMembers(groupId);
        const count = await this.prisma.groupMember.count({ where: { group_uuid: groupId } });
        if (count >= max) throw new UnprocessableEntityException({ message: `This group is full (${max} members)`, code: ErrorCodes.Groups.MEMBER_LIMIT_REACHED });
        await this.prisma.$transaction(async (tx) => {
            if (invite) {
                // Conditional update: two people racing on one link — only the first one gets in.
                const claimed = await tx.groupInvite.updateMany({
                    where: { id: invite.id, status: GroupInviteStatus.PENDING },
                    data: { status: GroupInviteStatus.ACCEPTED, invitee_uuid: userId, responded_at: new Date() },
                });
                if (!claimed.count) throw new GoneException({ message: 'This invite has already been used', code: ErrorCodes.Groups.INVITE_INVALID });
            }
            await tx.groupMember.create({ data: { group_uuid: groupId, user_uuid: userId, role: GroupRole.MEMBER, sharing_enabled: !!dto.sharing_enabled } });
        });
        await this.closeInvitesFor(groupId, userId, invite?.id);
        this.myInvitesChanged([userId]);
        this.invitesChanged(groupId);
        await this.groups.broadcastMember(groupId, userId);
        this.events.emit(TripGroupEvents.TRAVELLER_JOINED, { groupId, userId } satisfies TravellerJoinedEvent);
        return { group_id: groupId, already_member: false };
    }

    /** Other pending invites of this user to the same group are settled by joining. */
    private closeInvitesFor(groupId: string, userId: string, exceptId?: string) {
        return this.prisma.groupInvite.updateMany({
            where: { group_uuid: groupId, invitee_uuid: userId, status: GroupInviteStatus.PENDING, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
            data: { status: GroupInviteStatus.ACCEPTED, responded_at: new Date() },
        });
    }

    private async resolveToken(token: string): Promise<Resolved> {
        if (!TOKEN_REGEX.test(token)) throw new NotFoundException({ message: 'This invite link is not valid', code: ErrorCodes.Groups.INVITE_INVALID });
        const invite = await this.prisma.groupInvite.findUnique({ where: { token } });
        if (invite) return { kind: 'invite', invite: this.assertOpen(invite), groupId: invite.group_uuid };
        const group = await this.prisma.travelGroup.findUnique({ where: { join_token: token }, select: { id: true } });
        if (group) return { kind: 'group', groupId: group.id };
        throw new NotFoundException({ message: 'This invite link is not valid any more', code: ErrorCodes.Groups.INVITE_INVALID });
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
                this.prisma.travelGroup.findUnique({ where: { id: invite.group_uuid }, select: { name: true, trip: { select: { name: true, organization: { select: { name: true } } } } } }),
                invite.inviter_uuid ? this.prisma.user.findUnique({ where: { id: invite.inviter_uuid }, select: { display_name: true, email: true } }) : null,
                this.prisma.pushSubscription.findMany({ where: { user_uuid: invite.invitee_uuid } }),
            ]);
            const body = group?.trip
                ? `${group.trip.organization.name} invited you to “${group.name}” · ${group.trip.name}`
                : `${nameOf(inviter) ?? 'Someone'} invited you to “${group?.name ?? 'a group'}” on TripMe`;
            for (const s of subs) {
                await this.notifications.sendTo(s, { title: group?.trip ? 'Trip invite' : 'Group invite', body, url: `/groups?invite=${invite.id}`, tag: `group-invite-${invite.id}` });
            }
        } catch (e) {
            this.logger.warn(`Invite push failed: ${(e as Error).message}`);
        }
    }

    /** Emails the join link (agency trip groups). False when it couldn't be sent, so the agency can share the link by hand. */
    private async emailInvite(invite: GroupInvite, email: string, travellerName?: string): Promise<boolean> {
        try {
            const group = await this.prisma.travelGroup.findUnique({
                where: { id: invite.group_uuid },
                select: { name: true, trip: { select: { name: true, organization: { select: { name: true } } } } },
            });
            if (!group?.trip) return false;
            const result = await this.mail.sendEmail({
                to: email,
                from: EmailConfig.email_addresses.alert,
                subject: `${group.trip.organization.name} invited you to ${group.trip.name}`,
                template_id: EmailConfig.templates.trip_invite.template_id,
                dynamic_template_data: {
                    agencyName: group.trip.organization.name,
                    tripName: group.trip.name,
                    groupName: group.name,
                    travellerName: travellerName ?? null,
                    joinUrl: this.groups.joinUrl(invite.token),
                },
            });
            // Resend reports rejections (unverified domain, bad address) as `error` instead of throwing.
            const error = (result as { error?: { message?: string } | null } | undefined)?.error;
            if (error) throw new Error(error.message ?? 'Resend rejected the email');
            return true;
        } catch (e) {
            this.logger.warn(`Trip invite email failed: ${(e as Error).message}`);
            return false;
        }
    }
}

/** `petros@yahoo.com` → `pe***@yahoo.com` */
const maskEmail = (email: string): string => {
    const [name, domain = ''] = email.split('@');
    return `${name.slice(0, 2)}***@${domain}`;
};

const newToken = () => randomBytes(24).toString('base64url');

/** Trip invites stay valid longer: agencies send them weeks before departure. */
const tripInviteTtl = () => 60 * 24 * HOUR;

const errorMessage = (e: HttpException): string => {
    const res = e.getResponse();
    return typeof res === 'string' ? res : ((res as { message?: string | string[] }).message?.toString() ?? e.message);
};

/** Validates one CSV row the way the single-invite form does. */
const parseRow = (row: BulkInviteRowDto): InviteTarget | { error: string } => {
    const name = row.name?.trim().slice(0, 80) || undefined;
    const rawPhone = row.phone?.trim();
    const rawEmail = row.email?.trim().toLowerCase();
    const phone = rawPhone ? (normalizePhone(rawPhone) as string) : undefined;
    if (phone && !E164_REGEX.test(phone)) return { error: `“${rawPhone}” isn't a phone number in international format (+30…)` };
    if (rawEmail && !isEmail(rawEmail)) return { error: `“${rawEmail}” isn't a valid email` };
    if (!phone && !rawEmail) return { error: 'No phone or email' };
    return { phone, email: rawEmail || undefined, name };
};
