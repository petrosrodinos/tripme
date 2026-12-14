import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { GroupInviteStatus, GroupRole, Prisma, type AgencyCustomer } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { ErrorCodes } from '@/shared/config/error-codes';
import { InvitesService } from '@/modules/groups/services/invites.service';
import { TripGroupEvents, type TravellerInvitedEvent, type TravellerJoinedEvent } from '@/modules/groups/groups.events';
import { AgenciesService } from './agencies.service';
import { statusOf, toDay } from '../utils/trip-dates.utils';
import type { AddCustomerToTripDto, CreateCustomerDto, UpdateCustomerDto } from '../dto/workspace.dto';
import type { CustomerQueryType } from '../dto/workspace-query.schema';
import type { CustomerDetail, CustomerRow, CustomerTrip } from '../interfaces/workspace.interface';

type Participation = Map<string, CustomerTrip>;

/** The profile fields of a create/update (undefined = leave as is, null = clear). */
const profileData = (dto: UpdateCustomerDto) => ({
    date_of_birth: dto.date_of_birth === undefined ? undefined : dto.date_of_birth === null ? null : new Date(`${dto.date_of_birth}T00:00:00.000Z`),
    nationality: dto.nationality,
    preferred_language: dto.preferred_language,
    emergency_contact_name: dto.emergency_contact_name,
    emergency_contact_relation: dto.emergency_contact_relation,
    emergency_contact_phone: dto.emergency_contact_phone,
    allergies: dto.allergies,
    dietary: dto.dietary,
    medical_notes: dto.medical_notes,
});

/**
 * The agency's CRM (spec §12.7): every traveller it invited or took on a trip, kept in step with trip
 * invites and joins, with the agency's own notes and tags.
 */
@Injectable()
export class CustomersService {
    private readonly logger = new Logger(CustomersService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly agencies: AgenciesService,
        private readonly invites: InvitesService,
    ) {}

    async list(userId: string, orgId: string, q: CustomerQueryType) {
        await this.agencies.assertStaff(orgId, userId);
        const where: Prisma.AgencyCustomerWhereInput = { org_uuid: orgId };
        if (q.q) {
            where.OR = [
                { name: { contains: q.q, mode: 'insensitive' } },
                { email: { contains: q.q, mode: 'insensitive' } },
                { phone: { contains: q.q.replace(/[\s()-]/g, '') } },
                { notes: { contains: q.q, mode: 'insensitive' } },
            ];
        }
        if (q.tag) where.tags = { has: q.tag.toLowerCase() };
        const customers = await this.prisma.agencyCustomer.findMany({ where, orderBy: { updated_at: 'desc' }, take: 5000 });
        const trips = await this.participation(orgId, customers);
        let rows = customers.map((c) => this.toRow(c, trips.get(c.id) ?? new Map()));
        if (q.trip_id) rows = rows.filter((r) => trips.get(r.id)?.has(q.trip_id!));
        if (q.repeat) rows = rows.filter((r) => r.trip_count >= 2);
        const total = rows.length;
        const totalPages = Math.ceil(total / q.limit);
        const tags = [...new Set(customers.flatMap((c) => c.tags))].sort();
        return {
            data: rows.slice((q.page - 1) * q.limit, q.page * q.limit),
            tags,
            pagination: { total, page: q.page, limit: q.limit, total_pages: totalPages, has_next: q.page < totalPages, has_prev: q.page > 1 },
        };
    }

    async get(userId: string, orgId: string, customerId: string): Promise<CustomerDetail> {
        await this.agencies.assertStaff(orgId, userId);
        const c = await this.find(orgId, customerId);
        const trips = (await this.participation(orgId, [c])).get(c.id) ?? new Map();
        return {
            ...this.toRow(c, trips),
            notes: c.notes,
            date_of_birth: c.date_of_birth ? c.date_of_birth.toISOString().slice(0, 10) : null,
            nationality: c.nationality,
            preferred_language: c.preferred_language,
            emergency_contact_name: c.emergency_contact_name,
            emergency_contact_relation: c.emergency_contact_relation,
            emergency_contact_phone: c.emergency_contact_phone,
            allergies: c.allergies,
            dietary: c.dietary,
            medical_notes: c.medical_notes,
            trips: [...trips.values()].sort((a, b) => b.starts_on.localeCompare(a.starts_on)),
            created_at: c.created_at,
        };
    }

    async create(userId: string, orgId: string, dto: CreateCustomerDto) {
        await this.agencies.assertStaff(orgId, userId);
        if (!dto.email && !dto.phone) throw new BadRequestException({ message: 'Enter an email or a phone number', code: ErrorCodes.Agencies.CUSTOMER_CONTACT_REQUIRED });
        const user = await this.findUser(dto.email ?? undefined, dto.phone ?? undefined);
        const customer = await this.write(() =>
            this.prisma.agencyCustomer.create({
                data: {
                    org_uuid: orgId,
                    user_uuid: user?.id ?? null,
                    name: dto.name ?? user?.display_name ?? null,
                    email: dto.email ?? null,
                    phone: dto.phone ?? null,
                    notes: dto.notes ?? null,
                    tags: dto.tags ?? [],
                    ...profileData(dto),
                },
            }),
        );
        return this.get(userId, orgId, customer.id);
    }

    async update(userId: string, orgId: string, customerId: string, dto: UpdateCustomerDto) {
        await this.agencies.assertStaff(orgId, userId);
        const c = await this.find(orgId, customerId);
        const email = dto.email === undefined ? c.email : dto.email;
        const phone = dto.phone === undefined ? c.phone : dto.phone;
        if (!email && !phone && !c.user_uuid) throw new BadRequestException({ message: 'Keep an email or a phone number', code: ErrorCodes.Agencies.CUSTOMER_CONTACT_REQUIRED });
        await this.write(() =>
            this.prisma.agencyCustomer.update({
                where: { id: c.id },
                data: { name: dto.name, email: dto.email, phone: dto.phone, notes: dto.notes, tags: dto.tags, ...profileData(dto) },
            }),
        );
        return this.get(userId, orgId, customerId);
    }

    /** Owners only: forgets the customer (their trip memberships stay). */
    async remove(userId: string, orgId: string, customerId: string) {
        await this.agencies.assertOwner(orgId, userId);
        await this.find(orgId, customerId);
        await this.prisma.agencyCustomer.delete({ where: { id: customerId } });
        return { deleted: true };
    }

    /** Invites the customer into a group of one of the agency's trips (the usual trip invite: email, push, link). */
    async addToTrip(userId: string, orgId: string, customerId: string, dto: AddCustomerToTripDto) {
        await this.agencies.assertStaff(orgId, userId);
        const c = await this.find(orgId, customerId);
        const group = await this.prisma.travelGroup.findFirst({ where: { id: dto.group_id, trip: { org_uuid: orgId } }, select: { id: true } });
        if (!group) throw new NotFoundException('Group not found');
        let { email, phone } = c;
        if (!email && !phone && c.user_uuid) {
            const u = await this.prisma.user.findUnique({ where: { id: c.user_uuid }, select: { email: true, phone: true } });
            email = u?.email ?? null;
            phone = u?.phone ?? null;
        }
        return this.invites.create(userId, group.id, { email: email ?? undefined, phone: phone ?? undefined, name: c.name ?? undefined });
    }

    async exportCsv(userId: string, orgId: string): Promise<string> {
        await this.agencies.assertStaff(orgId, userId);
        const customers = await this.prisma.agencyCustomer.findMany({ where: { org_uuid: orgId }, orderBy: { created_at: 'asc' } });
        const trips = await this.participation(orgId, customers);
        const cell = (v: unknown) => {
            const s = v == null ? '' : String(v);
            // Formula injection guard for spreadsheet apps.
            const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
            return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
        };
        const lines = [['name', 'email', 'phone', 'tags', 'trips', 'last_trip', 'has_account', 'notes'].join(',')];
        for (const c of customers) {
            const row = this.toRow(c, trips.get(c.id) ?? new Map());
            lines.push([c.name, c.email, c.phone, c.tags.join(' '), row.trip_count, row.last_trip?.name, row.has_account ? 'yes' : 'no', c.notes].map(cell).join(','));
        }
        return lines.join('\n') + '\n';
    }

    // ───────────── Kept in step with trips ─────────────

    @OnEvent(TripGroupEvents.TRAVELLER_INVITED)
    async onInvited(ev: TravellerInvitedEvent) {
        try {
            const email = ev.email?.toLowerCase();
            const user = ev.userId ? await this.prisma.user.findUnique({ where: { id: ev.userId }, select: { id: true, display_name: true } }) : null;
            await this.upsert(ev.orgId, { userId: user?.id, email, phone: ev.phone, name: ev.name ?? user?.display_name ?? undefined });
        } catch (e) {
            this.logger.warn(`CRM update after an invite failed: ${(e as Error).message}`);
        }
    }

    @OnEvent(TripGroupEvents.TRAVELLER_JOINED)
    async onJoined(ev: TravellerJoinedEvent) {
        try {
            const group = await this.prisma.travelGroup.findUnique({ where: { id: ev.groupId }, select: { trip: { select: { org_uuid: true } } } });
            if (!group?.trip) return;
            const user = await this.prisma.user.findUnique({ where: { id: ev.userId }, select: { email: true, phone: true, display_name: true } });
            if (!user) return;
            await this.upsert(group.trip.org_uuid, { userId: ev.userId, email: user.email.toLowerCase(), phone: user.phone ?? undefined, name: user.display_name ?? undefined });
        } catch (e) {
            this.logger.warn(`CRM update after a join failed: ${(e as Error).message}`);
        }
    }

    /** One customer per person: matched by account, then email, then phone; blanks are filled, nothing is overwritten. */
    async upsert(orgId: string, p: { userId?: string; email?: string; phone?: string; name?: string }) {
        const or: Prisma.AgencyCustomerWhereInput[] = [];
        if (p.userId) or.push({ user_uuid: p.userId });
        if (p.email) or.push({ email: p.email });
        if (p.phone) or.push({ phone: p.phone });
        if (!or.length) return;
        const matches = await this.prisma.agencyCustomer.findMany({ where: { org_uuid: orgId, OR: or } });
        const existing = matches.find((m) => p.userId && m.user_uuid === p.userId) ?? matches.find((m) => p.email && m.email === p.email) ?? matches[0];
        if (!existing) {
            await this.write(() =>
                this.prisma.agencyCustomer.create({ data: { org_uuid: orgId, user_uuid: p.userId ?? null, email: p.email ?? null, phone: p.phone ?? null, name: p.name ?? null } }),
            ).catch(() => undefined);
            return;
        }
        const taken = (field: 'email' | 'phone' | 'user_uuid', value?: string) => !value || matches.some((m) => m.id !== existing.id && m[field] === value);
        await this.prisma.agencyCustomer
            .update({
                where: { id: existing.id },
                data: {
                    user_uuid: existing.user_uuid ?? (taken('user_uuid', p.userId) ? undefined : p.userId),
                    email: existing.email ?? (taken('email', p.email) ? undefined : p.email),
                    phone: existing.phone ?? (taken('phone', p.phone) ? undefined : p.phone),
                    name: existing.name ?? p.name,
                },
            })
            .catch(() => undefined);
    }

    // ───────────── Internals ─────────────

    private async find(orgId: string, id: string) {
        const c = await this.prisma.agencyCustomer.findFirst({ where: { id, org_uuid: orgId } });
        if (!c) throw new NotFoundException('Customer not found');
        return c;
    }

    private async findUser(email?: string, phone?: string) {
        return (
            (email ? await this.prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } }, select: { id: true, display_name: true } }) : null) ??
            (phone ? await this.prisma.user.findUnique({ where: { phone }, select: { id: true, display_name: true } }) : null)
        );
    }

    private async write<T>(fn: () => Promise<T>): Promise<T> {
        try {
            return await fn();
        } catch (e) {
            if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
                throw new ConflictException({ message: 'Another customer already has this email or phone', code: ErrorCodes.Agencies.CUSTOMER_EXISTS });
            }
            throw e;
        }
    }

    /** Each customer's trips with the agency: joined (a traveller in a trip group) or invited (pending invite). */
    private async participation(orgId: string, customers: AgencyCustomer[]): Promise<Map<string, Participation>> {
        const out = new Map<string, Participation>();
        if (!customers.length) return out;
        const userIds = customers.map((c) => c.user_uuid).filter((x): x is string => !!x);
        const emails = customers.map((c) => c.email).filter((x): x is string => !!x);
        const phones = customers.map((c) => c.phone).filter((x): x is string => !!x);
        const tripSelect = { id: true, name: true, starts_on: true, ends_on: true } as const;
        const [members, invites] = await Promise.all([
            userIds.length
                ? this.prisma.groupMember.findMany({
                      where: { user_uuid: { in: userIds }, role: GroupRole.MEMBER, group: { trip: { org_uuid: orgId } } },
                      select: { user_uuid: true, group: { select: { id: true, name: true, trip: { select: tripSelect } } } },
                  })
                : [],
            emails.length || phones.length
                ? this.prisma.groupInvite.findMany({
                      where: {
                          status: GroupInviteStatus.PENDING,
                          expires_at: { gt: new Date() },
                          group: { trip: { org_uuid: orgId } },
                          OR: [...(emails.length ? [{ email: { in: emails, mode: 'insensitive' as const } }] : []), ...(phones.length ? [{ phone: { in: phones } }] : [])],
                      },
                      select: { email: true, phone: true, group: { select: { id: true, name: true, trip: { select: tripSelect } } } },
                  })
                : [],
        ]);
        const byUser = new Map(customers.filter((c) => c.user_uuid).map((c) => [c.user_uuid!, c.id]));
        const byEmail = new Map(customers.filter((c) => c.email).map((c) => [c.email!.toLowerCase(), c.id]));
        const byPhone = new Map(customers.filter((c) => c.phone).map((c) => [c.phone!, c.id]));
        const add = (customerId: string | undefined, group: { id: string; name: string; trip: { id: string; name: string; starts_on: Date; ends_on: Date } | null }, state: CustomerTrip['state']) => {
            if (!customerId || !group.trip) return;
            const map = out.get(customerId) ?? new Map<string, CustomerTrip>();
            // Joined wins over a leftover invite.
            if (map.get(group.trip.id)?.state === 'joined') return;
            map.set(group.trip.id, {
                trip_id: group.trip.id,
                name: group.trip.name,
                starts_on: toDay(group.trip.starts_on),
                ends_on: toDay(group.trip.ends_on),
                status: statusOf(group.trip),
                group_id: group.id,
                group_name: group.name,
                state,
            });
            out.set(customerId, map);
        };
        for (const m of members) add(byUser.get(m.user_uuid), m.group, 'joined');
        for (const i of invites) add((i.email && byEmail.get(i.email.toLowerCase())) || (i.phone ? byPhone.get(i.phone) : undefined), i.group, 'invited');
        return out;
    }

    private toRow(c: AgencyCustomer, trips: Participation): CustomerRow {
        const list = [...trips.values()].sort((a, b) => b.starts_on.localeCompare(a.starts_on));
        const joined = list.filter((t) => t.state === 'joined');
        return {
            id: c.id,
            name: c.name,
            email: c.email,
            phone: c.phone,
            tags: c.tags,
            has_account: !!c.user_uuid,
            trip_count: joined.length,
            invited_count: list.length - joined.length,
            last_trip: list[0] ? { id: list[0].trip_id, name: list[0].name, starts_on: list[0].starts_on, status: list[0].status } : null,
            updated_at: c.updated_at,
        };
    }
}
