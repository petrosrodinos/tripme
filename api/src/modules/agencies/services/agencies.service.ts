import { randomBytes } from 'node:crypto';
import { ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OnEvent } from '@nestjs/event-emitter';
import { GroupRole, OrgRole, type OrganizationInvite, type OrganizationMember } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { ErrorCodes } from '@/shared/config/error-codes';
import { Limits } from '@/shared/config/limits/limits.config';
import { UserEvents, type UserDeletingEvent, type UserRegisteredEvent } from '@/modules/users/users.events';
import { ResendMailService } from '@/integrations/notifications/resend/services/mail.service';
import { EmailConfig } from '@/shared/constants/email';
import { GroupsService, nameOf } from '@/modules/groups/services/groups.service';
import type { AddStaffDto, CreateAgencyDto, UpdateAgencyDto, UpdateStaffDto } from '../dto/agency.dto';
import { statusOf, toDay } from '../utils/trip-dates.utils';
import type { AddStaffResult, AgencyDetail, AgencyInvitePreview, AgencySummary, StaffDetail, StaffGroupView } from '../interfaces/agencies.interface';
import { CustomDomainService } from './custom-domain.service';

/**
 * Agencies (spec §12.7): a travel agency or tour operator and its staff. Owners manage the agency,
 * its staff and its trips; guides run the trips' groups. Travellers are never agency members.
 */
@Injectable()
export class AgenciesService {
    private readonly logger = new Logger(AgenciesService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly groups: GroupsService,
        private readonly config: ConfigService,
        private readonly mail: ResendMailService,
        private readonly domains: CustomDomainService,
    ) {}

    // ───────────── Access ─────────────

    /** The caller's role in the agency; 404 for anyone else so agency ids don't leak. */
    async assertStaff(orgId: string, userId: string): Promise<OrganizationMember> {
        const member = await this.prisma.organizationMember.findUnique({ where: { org_uuid_user_uuid: { org_uuid: orgId, user_uuid: userId } } });
        if (!member) throw new NotFoundException('Agency not found');
        return member;
    }

    async assertOwner(orgId: string, userId: string): Promise<OrganizationMember> {
        const member = await this.assertStaff(orgId, userId);
        if (member.role !== OrgRole.OWNER) throw new ForbiddenException({ message: "Only the agency's owners can do this", code: ErrorCodes.Agencies.OWNER_ONLY });
        return member;
    }

    // ───────────── Agencies ─────────────

    async list(userId: string): Promise<AgencySummary[]> {
        const memberships = await this.prisma.organizationMember.findMany({
            where: { user_uuid: userId },
            include: { organization: { include: { _count: { select: { trips: true, members: true } } } } },
            orderBy: { created_at: 'asc' },
        });
        return memberships.map((m) => ({
            id: m.organization.id,
            name: m.organization.name,
            role: m.role,
            trip_count: m.organization._count.trips,
            staff_count: m.organization._count.members,
            created_at: m.organization.created_at,
        }));
    }

    /** Anyone signed in can start an agency and becomes its owner. */
    async create(userId: string, dto: CreateAgencyDto): Promise<AgencyDetail> {
        await this.assertCanJoinAnother(userId);
        const org = await this.prisma.organization.create({ data: { name: dto.name, members: { create: { user_uuid: userId, role: OrgRole.OWNER } } } });
        return this.get(userId, org.id);
    }

    async get(userId: string, orgId: string): Promise<AgencyDetail> {
        const me = await this.assertStaff(orgId, userId);
        const org = await this.prisma.organization.findUniqueOrThrow({
            where: { id: orgId },
            include: {
                _count: { select: { trips: true } },
                members: { include: { user: { select: { display_name: true, email: true } } }, orderBy: [{ role: 'asc' }, { created_at: 'asc' }] },
                invites: { include: { inviter: { select: { display_name: true, email: true } } }, orderBy: { created_at: 'desc' } },
            },
        });
        const isOwner = me.role === OrgRole.OWNER;
        return {
            id: org.id,
            name: org.name,
            role: me.role,
            trip_count: org._count.trips,
            staff_count: org.members.length,
            created_at: org.created_at,
            staff: org.members.map((m) => ({ user_id: m.user_uuid, name: nameOf(m.user) ?? 'Staff', email: m.user.email, role: m.role, joined_at: m.created_at })),
            invites: isOwner
                ? org.invites.map((i) => ({
                      id: i.id,
                      email: i.email,
                      role: i.role,
                      invited_by: nameOf(i.inviter),
                      created_at: i.created_at,
                      expires_at: i.expires_at,
                      invite_url: this.inviteUrl(i.token),
                  }))
                : [],
        };
    }

    async update(userId: string, orgId: string, dto: UpdateAgencyDto) {
        await this.assertOwner(orgId, userId);
        if (dto.name) await this.prisma.organization.update({ where: { id: orgId }, data: { name: dto.name } });
        return this.get(userId, orgId);
    }

    /** Deletes the agency with all its trips and their groups. */
    async remove(userId: string, orgId: string) {
        await this.assertOwner(orgId, userId);
        await this.deleteAgency(orgId);
        return { deleted: true };
    }

    // ───────────── Staff ─────────────

    /**
     * Adds a guide or owner by email: an existing TripMe account joins at once; anyone else gets an
     * invite to sign up (emailed, and the link is returned so the owner can send it too).
     */
    async addStaff(userId: string, orgId: string, dto: AddStaffDto): Promise<AddStaffResult> {
        await this.assertOwner(orgId, userId);
        const role = dto.role ?? OrgRole.GUIDE;
        const user = await this.prisma.user.findFirst({ where: { email: { equals: dto.email, mode: 'insensitive' } }, select: { id: true } });
        if (user) {
            const existing = await this.prisma.organizationMember.findUnique({ where: { org_uuid_user_uuid: { org_uuid: orgId, user_uuid: user.id } } });
            if (existing) throw new ConflictException({ message: 'This person already works for the agency', code: ErrorCodes.Agencies.ALREADY_MEMBER });
            await this.assertStaffRoom(orgId, dto.email);
            await this.assertCanJoinAnother(user.id);
            await this.prisma.organizationMember.create({ data: { org_uuid: orgId, user_uuid: user.id, role } });
            // They signed up some other way since an invite was sent: it's done.
            await this.prisma.organizationInvite.deleteMany({ where: { org_uuid: orgId, email: dto.email } });
            return { ...(await this.get(userId, orgId)), invite: null };
        }

        await this.assertStaffRoom(orgId, dto.email);
        // Inviting the same email again sends a fresh link (and the old one stops working).
        const data = { role, token: newToken(), inviter_uuid: userId, expires_at: new Date(Date.now() + Limits.agency.staffInviteTtlMs) };
        const invite = await this.prisma.organizationInvite.upsert({
            where: { org_uuid_email: { org_uuid: orgId, email: dto.email } },
            create: { org_uuid: orgId, email: dto.email, ...data },
            update: { ...data, created_at: new Date() },
        });
        const email_sent = await this.emailStaffInvite(invite, userId);
        return { ...(await this.get(userId, orgId)), invite: { email: invite.email, invite_url: this.inviteUrl(invite.token), email_sent } };
    }

    /** Cancels an open staff invite (owners). */
    async revokeInvite(userId: string, orgId: string, inviteId: string) {
        await this.assertOwner(orgId, userId);
        const { count } = await this.prisma.organizationInvite.deleteMany({ where: { id: inviteId, org_uuid: orgId } });
        if (!count) throw new NotFoundException('Invite not found');
        return this.get(userId, orgId);
    }

    /** What the sign-up page shows for a staff invite link (no account needed). */
    async previewInvite(token: string): Promise<AgencyInvitePreview> {
        const invite = await this.prisma.organizationInvite.findUnique({
            where: { token },
            include: { organization: { select: { name: true } }, inviter: { select: { display_name: true, email: true } } },
        });
        if (!invite || invite.expires_at < new Date()) {
            throw new NotFoundException({ message: 'This invite has expired or was cancelled. Ask the agency to invite you again.', code: ErrorCodes.Agencies.INVITE_NOT_FOUND });
        }
        return { email: invite.email, role: invite.role, organization_name: invite.organization.name, invited_by: nameOf(invite.inviter) };
    }

    /**
     * A signed-in account accepts a staff invite. It must be the invited email: the link alone could
     * have been forwarded, and an invite can make someone an owner.
     */
    async acceptInvite(userId: string, token: string): Promise<{ agency_id: string; already_member: boolean }> {
        const invite = await this.prisma.organizationInvite.findUnique({ where: { token } });
        if (!invite || invite.expires_at < new Date()) {
            throw new NotFoundException({ message: 'This invite has expired or was cancelled. Ask the agency to invite you again.', code: ErrorCodes.Agencies.INVITE_NOT_FOUND });
        }
        const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } });
        if (user.email.toLowerCase() !== invite.email.toLowerCase()) {
            throw new ForbiddenException({ message: `This invite is for ${invite.email}. Sign in with that account to accept it.`, code: ErrorCodes.Agencies.INVITE_EMAIL_MISMATCH });
        }
        const existing = await this.prisma.organizationMember.findUnique({ where: { org_uuid_user_uuid: { org_uuid: invite.org_uuid, user_uuid: userId } } });
        if (existing) {
            await this.prisma.organizationInvite.delete({ where: { id: invite.id } });
            return { agency_id: invite.org_uuid, already_member: true };
        }
        await this.assertCanJoinAnother(userId);
        await this.prisma.$transaction([
            this.prisma.organizationMember.create({ data: { org_uuid: invite.org_uuid, user_uuid: userId, role: invite.role } }),
            this.prisma.organizationInvite.delete({ where: { id: invite.id } }),
        ]);
        return { agency_id: invite.org_uuid, already_member: false };
    }

    /**
     * A new account signed up from a staff invite: it joins the agency. The token proves the person
     * got the invite and the email must be the one invited, since sign-up doesn't verify emails.
     */
    @OnEvent(UserEvents.REGISTERED, { promisify: true })
    async onUserRegistered({ userId, email, agencyInvite }: UserRegisteredEvent) {
        if (!agencyInvite) return;
        try {
            const invite = await this.prisma.organizationInvite.findUnique({ where: { token: agencyInvite } });
            if (!invite || invite.expires_at < new Date() || invite.email.toLowerCase() !== email.toLowerCase()) return;
            await this.prisma.$transaction([
                this.prisma.organizationMember.upsert({
                    where: { org_uuid_user_uuid: { org_uuid: invite.org_uuid, user_uuid: userId } },
                    create: { org_uuid: invite.org_uuid, user_uuid: userId, role: invite.role },
                    update: {},
                }),
                this.prisma.organizationInvite.delete({ where: { id: invite.id } }),
            ]);
        } catch (e) {
            this.logger.warn(`Sign-up: could not accept agency invite: ${(e as Error).message}`);
        }
    }

    /** A team member's profile and the groups they lead. Any team member can look. */
    async getStaff(userId: string, orgId: string, staffId: string): Promise<StaffDetail> {
        const me = await this.assertStaff(orgId, userId);
        const target = await this.prisma.organizationMember.findUnique({
            where: { org_uuid_user_uuid: { org_uuid: orgId, user_uuid: staffId } },
            include: { user: { select: { display_name: true, email: true, phone: true } } },
        });
        if (!target) throw new NotFoundException('Staff member not found');
        const led = await this.prisma.groupMember.findMany({
            where: { user_uuid: staffId, role: GroupRole.GUIDE, group: { trip: { org_uuid: orgId } } },
            select: {
                group: {
                    select: {
                        id: true,
                        name: true,
                        trip: { select: { id: true, name: true, starts_on: true, ends_on: true } },
                        _count: { select: { members: { where: { role: GroupRole.MEMBER } } } },
                    },
                },
            },
        });
        const order = { ongoing: 0, upcoming: 1, past: 2 } as const;
        const groups: StaffGroupView[] = led
            .filter((l) => l.group.trip)
            .map((l) => ({
                group_id: l.group.id,
                group_name: l.group.name,
                traveller_count: l.group._count.members,
                trip: { id: l.group.trip!.id, name: l.group.trip!.name, starts_on: toDay(l.group.trip!.starts_on), ends_on: toDay(l.group.trip!.ends_on), status: statusOf(l.group.trip!) },
            }))
            // Running first, then what's coming (soonest first), then what's done (latest first).
            .sort(
                (a, b) =>
                    order[a.trip.status] - order[b.trip.status] || (a.trip.status === 'past' ? b.trip.starts_on.localeCompare(a.trip.starts_on) : a.trip.starts_on.localeCompare(b.trip.starts_on)),
            );
        const count = (status: StaffGroupView['trip']['status']) => groups.filter((g) => g.trip.status === status).length;
        const isOwner = me.role === OrgRole.OWNER;
        return {
            user_id: target.user_uuid,
            name: nameOf(target.user) ?? 'Staff',
            email: target.user.email,
            phone: target.user.phone,
            role: target.role,
            joined_at: target.created_at,
            job_title: target.job_title,
            languages: target.languages,
            notes: isOwner ? target.notes : null,
            can_edit: isOwner || staffId === userId,
            stats: {
                ongoing: count('ongoing'),
                upcoming: count('upcoming'),
                past: count('past'),
                trips: new Set(groups.map((g) => g.trip.id)).size,
                travellers: groups.reduce((n, g) => n + g.traveller_count, 0),
            },
            groups,
        };
    }

    /** Owners edit anyone's role, title, languages and notes; a team member can edit their own title and languages. */
    async updateStaff(userId: string, orgId: string, staffId: string, dto: UpdateStaffDto) {
        const me = await this.assertStaff(orgId, userId);
        const isOwner = me.role === OrgRole.OWNER;
        if (!isOwner && (staffId !== userId || dto.role !== undefined || dto.notes !== undefined)) {
            throw new ForbiddenException({ message: "Only the agency's owners can do this", code: ErrorCodes.Agencies.OWNER_ONLY });
        }
        const target = await this.findStaff(orgId, staffId);
        if (dto.role !== undefined && target.role === OrgRole.OWNER && dto.role !== OrgRole.OWNER) await this.assertNotLastOwner(orgId);
        await this.prisma.organizationMember.update({ where: { id: target.id }, data: { role: dto.role, job_title: dto.job_title, languages: dto.languages, notes: dto.notes } });
        return this.get(userId, orgId);
    }

    /** Owners remove staff; anyone can leave. Guides who go also leave the agency's trip groups. */
    async removeStaff(userId: string, orgId: string, staffId: string) {
        if (staffId === userId) await this.assertStaff(orgId, userId);
        else await this.assertOwner(orgId, userId);
        const target = await this.findStaff(orgId, staffId);
        if (target.role === OrgRole.OWNER) await this.assertNotLastOwner(orgId);
        await this.leaveAgency(target);
        return staffId === userId ? { left: true } : this.get(userId, orgId);
    }

    // ───────────── Internals ─────────────

    private async findStaff(orgId: string, staffId: string) {
        const target = await this.prisma.organizationMember.findUnique({ where: { org_uuid_user_uuid: { org_uuid: orgId, user_uuid: staffId } } });
        if (!target) throw new NotFoundException('Staff member not found');
        return target;
    }

    /** Staff plus open invites (other than this email's) stay within the agency's limit. */
    private async assertStaffRoom(orgId: string, email: string) {
        const [staff, invites] = await Promise.all([
            this.prisma.organizationMember.count({ where: { org_uuid: orgId } }),
            this.prisma.organizationInvite.count({ where: { org_uuid: orgId, NOT: { email } } }),
        ]);
        if (staff + invites >= Limits.agency.maxStaff) {
            throw new UnprocessableEntityException({ message: `An agency can have at most ${Limits.agency.maxStaff} staff`, code: ErrorCodes.Agencies.STAFF_LIMIT_REACHED });
        }
    }

    private inviteUrl(token: string) {
        const base = (this.config.get<string>('APP_URL') ?? '').replace(/\/$/, '');
        return `${base}/agency-invite/${encodeURIComponent(token)}`;
    }

    /** Emails the invite; false when email isn't set up here (no Resend key or sender) or the send failed, so the owner can share the link by hand. */
    private async emailStaffInvite(invite: OrganizationInvite, inviterId: string): Promise<boolean> {
        if (!this.config.get<string>('RESEND_API_KEY') || !EmailConfig.email_addresses.alert) return false;
        try {
            const [org, inviter] = await Promise.all([
                this.prisma.organization.findUnique({ where: { id: invite.org_uuid }, select: { name: true } }),
                this.prisma.user.findUnique({ where: { id: inviterId }, select: { display_name: true, email: true } }),
            ]);
            if (!org) return false;
            const result = await this.mail.sendEmail({
                to: invite.email,
                from: EmailConfig.email_addresses.alert,
                subject: `${org.name} invited you to their team on TripMe`,
                template_id: EmailConfig.templates.agency_invite.template_id,
                dynamic_template_data: {
                    agencyName: org.name,
                    inviterName: inviter?.display_name ?? null,
                    roleLabel: invite.role === OrgRole.OWNER ? 'an owner' : 'a guide',
                    inviteUrl: this.inviteUrl(invite.token),
                },
            });
            // Resend reports rejections (unverified domain, bad address) as `error` instead of throwing.
            const error = (result as { error?: { message?: string } | null } | undefined)?.error;
            if (error) throw new Error(error.message ?? 'Resend rejected the email');
            return true;
        } catch (e) {
            this.logger.warn(`Agency invite email failed: ${(e as Error).message}`);
            return false;
        }
    }

    private async assertNotLastOwner(orgId: string) {
        const owners = await this.prisma.organizationMember.count({ where: { org_uuid: orgId, role: OrgRole.OWNER } });
        if (owners <= 1) throw new UnprocessableEntityException({ message: 'An agency needs at least one owner. Make someone else an owner first.', code: ErrorCodes.Agencies.LAST_OWNER });
    }

    private async assertCanJoinAnother(userId: string) {
        const count = await this.prisma.organizationMember.count({ where: { user_uuid: userId } });
        if (count >= Limits.agency.maxPerUser) {
            throw new UnprocessableEntityException({ message: `Someone can work for at most ${Limits.agency.maxPerUser} agencies`, code: ErrorCodes.Agencies.LIMIT_REACHED });
        }
    }

    private async leaveAgency(member: OrganizationMember) {
        const guided = await this.prisma.groupMember.findMany({
            where: { user_uuid: member.user_uuid, role: GroupRole.GUIDE, group: { trip: { org_uuid: member.org_uuid } } },
            select: { group_uuid: true },
        });
        await this.prisma.organizationMember.delete({ where: { id: member.id } });
        await this.groups.dropFromGroups(
            member.user_uuid,
            guided.map((g) => g.group_uuid),
            'removed',
        );
    }

    private async deleteAgency(orgId: string) {
        const { custom_domain } = await this.prisma.organization.findUniqueOrThrow({ where: { id: orgId }, select: { custom_domain: true } });
        const groups = await this.prisma.travelGroup.findMany({ where: { trip: { org_uuid: orgId } }, select: { id: true } });
        await this.groups.deleteGroups(groups.map((g) => g.id));
        await this.prisma.organization.delete({ where: { id: orgId } });
        // Take its custom domain off the web host too (best effort, like changing the domain).
        if (custom_domain) void this.domains.disconnect(custom_domain);
    }

    /** Before an account is deleted: an agency it alone owns passes to its longest-serving staff member, or is deleted. */
    @OnEvent(UserEvents.DELETING, { promisify: true })
    async onUserDeleting({ userId }: UserDeletingEvent) {
        const memberships = await this.prisma.organizationMember.findMany({ where: { user_uuid: userId } });
        for (const m of memberships) {
            try {
                if (m.role === OrgRole.OWNER) {
                    const otherOwners = await this.prisma.organizationMember.count({ where: { org_uuid: m.org_uuid, role: OrgRole.OWNER, NOT: { id: m.id } } });
                    if (!otherOwners) {
                        const next = await this.prisma.organizationMember.findFirst({ where: { org_uuid: m.org_uuid, NOT: { id: m.id } }, orderBy: { created_at: 'asc' } });
                        if (next) await this.prisma.organizationMember.update({ where: { id: next.id }, data: { role: OrgRole.OWNER } });
                        else {
                            await this.deleteAgency(m.org_uuid);
                            continue;
                        }
                    }
                }
                await this.leaveAgency(m);
            } catch (e) {
                this.logger.warn(`Account deletion: could not leave agency ${m.org_uuid}: ${(e as Error).message}`);
            }
        }
    }
}

const newToken = () => randomBytes(24).toString('base64url');
