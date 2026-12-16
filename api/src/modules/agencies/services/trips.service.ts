import { BadRequestException, Injectable, Logger, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { GroupInviteStatus, GroupRole, type Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { ErrorCodes } from '@/shared/config/error-codes';
import { Limits } from '@/shared/config/limits/limits.config';
import { GroupsService, isTraveller, nameOf } from '@/modules/groups/services/groups.service';
import { AgenciesService } from './agencies.service';
import type { CreateTripDto, CreateTripGroupDto, UpdateTripDto, UpdateTripGroupDto } from '../dto/trip.dto';
import type { TripSettingsDto } from '../dto/workspace.dto';
import type { TripQueryType } from '../dto/trip-query.schema';
import type { TripDetail, TripGroupView, TripSummary } from '../interfaces/agencies.interface';

import { DAY_MS as DAY, statusOf, toDate, toDay, todayUtc } from '../utils/trip-dates.utils';

const GROUP_INCLUDE = {
    members: { select: { user_uuid: true, role: true, sharing_enabled: true, user: { select: { display_name: true, email: true } } } },
    meeting_point: { select: { name: true, meet_at: true } },
    arrivals: { select: { user_uuid: true } },
    _count: { select: { invites: { where: { status: GroupInviteStatus.PENDING } } } },
} satisfies Prisma.TravelGroupInclude;

type GroupRow = Prisma.TravelGroupGetPayload<{ include: typeof GROUP_INCLUDE }>;

/** An agency's trips and the groups travellers are split into (spec §12.7). Staff see all of them; owners change them. */
@Injectable()
export class TripsService {
    private readonly logger = new Logger(TripsService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly agencies: AgenciesService,
        private readonly groups: GroupsService,
    ) {}

    async list(userId: string, orgId: string, query: TripQueryType) {
        await this.agencies.assertStaff(orgId, userId);
        const today = todayUtc();
        const when: Record<TripQueryType['when'], Prisma.TripWhereInput> = {
            upcoming: { starts_on: { gt: today } },
            ongoing: { starts_on: { lte: today }, ends_on: { gte: today } },
            past: { ends_on: { lt: today } },
            all: {},
        };
        const where: Prisma.TripWhereInput = { org_uuid: orgId, ...when[query.when] };
        const [trips, total] = await Promise.all([
            this.prisma.trip.findMany({
                where,
                include: { groups: { select: { members: { select: { role: true } } } } },
                // Coming trips soonest first; past and "all" newest first.
                orderBy: { starts_on: query.when === 'upcoming' || query.when === 'ongoing' ? 'asc' : 'desc' },
                skip: (query.page - 1) * query.limit,
                take: query.limit,
            }),
            this.prisma.trip.count({ where }),
        ]);
        const totalPages = Math.ceil(total / query.limit);
        return {
            data: trips.map((t) => this.toSummary(t, t.groups)),
            pagination: { total, page: query.page, limit: query.limit, total_pages: totalPages, has_next: query.page < totalPages, has_prev: query.page > 1 },
        };
    }

    async create(userId: string, orgId: string, dto: CreateTripDto) {
        await this.agencies.assertOwner(orgId, userId);
        const dates = this.dates(dto.starts_on, dto.ends_on);
        const trip = await this.prisma.trip.create({ data: { org_uuid: orgId, name: dto.name, description: dto.description || null, ...dates } });
        return this.get(userId, trip.id);
    }

    async get(userId: string, tripId: string): Promise<TripDetail> {
        const trip = await this.prisma.trip.findUnique({
            where: { id: tripId },
            include: { organization: { select: { id: true, name: true } }, groups: { include: GROUP_INCLUDE, orderBy: { created_at: 'asc' } } },
        });
        if (!trip) throw new NotFoundException('Trip not found');
        const me = await this.agencies.assertStaff(trip.org_uuid, userId).catch(() => {
            throw new NotFoundException('Trip not found');
        });
        return {
            ...this.toSummary(trip, trip.groups),
            organization: trip.organization,
            role: me.role,
            groups: trip.groups.map((g) => this.toGroupView(g)),
            settings: {
                drift_alert_m: trip.drift_alert_m,
                review_url: trip.review_url,
                next_trip_title: trip.next_trip_title,
                next_trip_text: trip.next_trip_text,
                next_trip_url: trip.next_trip_url,
            },
        };
    }

    /** Safety and recap settings (owners): drift alert distance, review link, next-trip offer. */
    async updateSettings(userId: string, tripId: string, dto: TripSettingsDto) {
        await this.findOwned(userId, tripId);
        await this.prisma.trip.update({
            where: { id: tripId },
            data: { drift_alert_m: dto.drift_alert_m, review_url: dto.review_url, next_trip_title: dto.next_trip_title, next_trip_text: dto.next_trip_text, next_trip_url: dto.next_trip_url },
        });
        return this.get(userId, tripId);
    }

    async update(userId: string, tripId: string, dto: UpdateTripDto) {
        const trip = await this.findOwned(userId, tripId);
        const dates = dto.starts_on || dto.ends_on ? this.dates(dto.starts_on ?? toDay(trip.starts_on), dto.ends_on ?? toDay(trip.ends_on)) : {};
        await this.prisma.trip.update({
            where: { id: tripId },
            data: { ...(dto.name ? { name: dto.name } : {}), ...(dto.description !== undefined ? { description: dto.description || null } : {}), ...dates },
        });
        return this.get(userId, tripId);
    }

    async remove(userId: string, tripId: string) {
        await this.findOwned(userId, tripId);
        const groups = await this.prisma.travelGroup.findMany({ where: { trip_uuid: tripId }, select: { id: true } });
        await this.groups.deleteGroups(groups.map((g) => g.id));
        await this.prisma.trip.delete({ where: { id: tripId } });
        return { deleted: true };
    }

    // ───────────── Trip groups ─────────────

    async createGroup(userId: string, tripId: string, dto: CreateTripGroupDto) {
        const trip = await this.findOwned(userId, tripId);
        const count = await this.prisma.travelGroup.count({ where: { trip_uuid: tripId } });
        if (count >= Limits.agency.maxGroupsPerTrip) {
            throw new UnprocessableEntityException({ message: `A trip can have at most ${Limits.agency.maxGroupsPerTrip} groups`, code: ErrorCodes.Agencies.GROUP_LIMIT_REACHED });
        }
        const guides = await this.assertGuides(trip.org_uuid, dto.guide_ids ?? []);
        await this.prisma.travelGroup.create({
            data: { name: dto.name, trip_uuid: tripId, created_by_uuid: userId, members: { create: guides.map((id) => ({ user_uuid: id, role: GroupRole.GUIDE })) } },
        });
        return this.get(userId, tripId);
    }

    /** Renames a group and / or replaces its guides. */
    async updateGroup(userId: string, tripId: string, groupId: string, dto: UpdateTripGroupDto) {
        const trip = await this.findOwned(userId, tripId);
        const group = await this.prisma.travelGroup.findFirst({ where: { id: groupId, trip_uuid: tripId }, include: { members: true } });
        if (!group) throw new NotFoundException('Group not found');
        if (dto.name) await this.groups.rename(userId, groupId, { name: dto.name });
        if (dto.guide_ids) {
            const wanted = new Set(await this.assertGuides(trip.org_uuid, dto.guide_ids));
            const current = group.members.filter((m) => m.role === GroupRole.GUIDE);
            const gone = current.filter((m) => !wanted.has(m.user_uuid));
            for (const m of gone) await this.groups.dropFromGroups(m.user_uuid, [groupId], 'removed');
            for (const guideId of wanted) {
                const existing = group.members.find((m) => m.user_uuid === guideId);
                if (existing?.role === GroupRole.GUIDE) continue;
                await this.prisma.groupMember.upsert({
                    where: { group_uuid_user_uuid: { group_uuid: groupId, user_uuid: guideId } },
                    create: { group_uuid: groupId, user_uuid: guideId, role: GroupRole.GUIDE },
                    update: { role: GroupRole.GUIDE },
                });
                await this.groups.broadcastMember(groupId, guideId);
            }
        }
        return this.get(userId, tripId);
    }

    // ───────────── Housekeeping ─────────────

    /** Location sharing in trip groups ends on its own once the trip is over (with a margin for time zones). */
    @Cron(CronExpression.EVERY_HOUR)
    async endFinishedTrips() {
        try {
            const cutoff = new Date(Date.now() - Limits.agency.tripEndGraceMs - DAY);
            const sharing = await this.prisma.groupMember.findMany({
                where: { sharing_enabled: true, group: { trip: { ends_on: { lt: cutoff } } } },
                select: { id: true, user_uuid: true, group_uuid: true },
            });
            if (!sharing.length) return;
            await this.prisma.groupMember.updateMany({ where: { id: { in: sharing.map((s) => s.id) } }, data: { sharing_enabled: false } });
            await this.groups.clearLocationsIfNotSharing([...new Set(sharing.map((s) => s.user_uuid))]);
            for (const s of sharing) await this.groups.broadcastMember(s.group_uuid, s.user_uuid);
            this.logger.log(`Trips ended: location sharing turned off for ${sharing.length} trip group member(s)`);
        } catch (e) {
            this.logger.warn(`Ending finished trips failed: ${(e as Error).message}`);
        }
    }

    // ───────────── Internals ─────────────

    private async findOwned(userId: string, tripId: string) {
        const trip = await this.prisma.trip.findUnique({ where: { id: tripId } });
        if (!trip) throw new NotFoundException('Trip not found');
        await this.agencies.assertStaff(trip.org_uuid, userId).catch(() => {
            throw new NotFoundException('Trip not found');
        });
        await this.agencies.assertOwner(trip.org_uuid, userId);
        return trip;
    }

    /** Guides must work for the agency. */
    private async assertGuides(orgId: string, ids: string[]) {
        const unique = [...new Set(ids)];
        if (!unique.length) return [];
        const staff = await this.prisma.organizationMember.findMany({ where: { org_uuid: orgId, user_uuid: { in: unique } }, select: { user_uuid: true } });
        if (staff.length !== unique.length) throw new BadRequestException({ message: "Guides must be the agency's staff", code: ErrorCodes.Agencies.NOT_STAFF });
        return unique;
    }

    private dates(startsOn: string, endsOn: string) {
        const starts_on = toDate(startsOn);
        const ends_on = toDate(endsOn);
        if (Number.isNaN(starts_on.getTime()) || Number.isNaN(ends_on.getTime())) {
            throw new BadRequestException({ message: 'Enter valid dates', code: ErrorCodes.Agencies.TRIP_DATES_INVALID });
        }
        if (ends_on < starts_on) throw new BadRequestException({ message: "The last day can't be before the first", code: ErrorCodes.Agencies.TRIP_DATES_INVALID });
        if ((ends_on.getTime() - starts_on.getTime()) / DAY + 1 > Limits.agency.maxTripDays) {
            throw new BadRequestException({ message: `A trip can last at most ${Limits.agency.maxTripDays} days`, code: ErrorCodes.Agencies.TRIP_DATES_INVALID });
        }
        return { starts_on, ends_on };
    }

    private toSummary(trip: { id: string; name: string; description: string | null; starts_on: Date; ends_on: Date }, groups: { members: { role: GroupRole }[] }[]): TripSummary {
        return {
            id: trip.id,
            name: trip.name,
            description: trip.description,
            starts_on: toDay(trip.starts_on),
            ends_on: toDay(trip.ends_on),
            status: statusOf(trip),
            group_count: groups.length,
            traveller_count: groups.reduce((n, g) => n + g.members.filter((m) => isTraveller(m.role)).length, 0),
        };
    }

    private toGroupView(g: GroupRow): TripGroupView {
        const travellers = g.members.filter((m) => isTraveller(m.role));
        return {
            id: g.id,
            name: g.name,
            guides: g.members.filter((m) => m.role === GroupRole.GUIDE).map((m) => ({ user_id: m.user_uuid, name: nameOf(m.user) ?? 'Guide' })),
            traveller_count: travellers.length,
            sharing_count: travellers.filter((m) => m.sharing_enabled).length,
            pending_invites: g._count.invites,
            meeting_point: g.meeting_point ? { name: g.meeting_point.name, meet_at: g.meeting_point.meet_at } : null,
            headcount: this.groups.headcountOf(g.members, g.arrivals, null),
            join_url: g.join_token ? this.groups.joinUrl(g.join_token) : null,
        };
    }
}
