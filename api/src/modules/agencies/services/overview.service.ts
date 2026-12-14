import { Injectable } from '@nestjs/common';
import { GroupInviteStatus, GroupRole, PartnerRequestStatus } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { GroupsService, isTraveller } from '@/modules/groups/services/groups.service';
import { AgenciesService } from './agencies.service';
import { REQUEST_INCLUDE, toRequestView } from './partners.service';
import { TripAlertsService } from './trip-alerts.service';
import { DAY_MS, statusOf, toDay, todayUtc } from '../utils/trip-dates.utils';
import type { AgencyOverview, MeetingToday } from '../interfaces/workspace.interface';

/** The agency dashboard's first page (spec §12.7): what needs attention today, and the season in numbers. */
@Injectable()
export class OverviewService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly agencies: AgenciesService,
        private readonly groups: GroupsService,
        private readonly alerts: TripAlertsService,
    ) {}

    async get(userId: string, orgId: string, now = new Date()): Promise<AgencyOverview> {
        await this.agencies.assertStaff(orgId, userId);
        const today = todayUtc();
        const yearStart = new Date(Date.UTC(today.getUTCFullYear(), 0, 1));
        const [ongoing, upcoming, soonTrips, seasonMembers, customers, alertCount, requestCount, pendingInvites, alerts, requests] = await Promise.all([
            this.prisma.trip.count({ where: { org_uuid: orgId, starts_on: { lte: today }, ends_on: { gte: today } } }),
            this.prisma.trip.count({ where: { org_uuid: orgId, starts_on: { gt: today } } }),
            this.prisma.trip.findMany({
                where: { org_uuid: orgId, ends_on: { gte: today }, starts_on: { lte: new Date(today.getTime() + 7 * DAY_MS) } },
                include: {
                    groups: {
                        select: {
                            id: true,
                            name: true,
                            members: { select: { user_uuid: true, role: true } },
                            arrivals: { select: { user_uuid: true } },
                            meeting_point: { select: { name: true, meet_at: true } },
                        },
                    },
                },
                orderBy: { starts_on: 'asc' },
                take: 12,
            }),
            this.prisma.groupMember.findMany({
                where: { role: GroupRole.MEMBER, group: { trip: { org_uuid: orgId, starts_on: { gte: yearStart } } } },
                select: { user_uuid: true },
                distinct: ['user_uuid'],
            }),
            this.prisma.agencyCustomer.findMany({ where: { org_uuid: orgId }, select: { user_uuid: true } }),
            this.prisma.tripAlert.count({ where: { trip: { org_uuid: orgId }, resolved_at: null } }),
            this.prisma.partnerRequest.count({ where: { partner: { org_uuid: orgId }, status: PartnerRequestStatus.REQUESTED } }),
            this.prisma.groupInvite.count({ where: { status: GroupInviteStatus.PENDING, expires_at: { gt: now }, group: { trip: { org_uuid: orgId } } } }),
            this.alerts.listForAgency(userId, orgId, { status: 'open', page: 1, limit: 5 }),
            this.prisma.partnerRequest.findMany({
                where: { partner: { org_uuid: orgId }, status: PartnerRequestStatus.REQUESTED },
                include: REQUEST_INCLUDE,
                orderBy: { created_at: 'desc' },
                take: 5,
            }),
        ]);

        // Repeat customers: travellers on two or more of the agency's trips.
        const tripsPerUser = await this.prisma.groupMember.groupBy({
            by: ['user_uuid'],
            where: { role: GroupRole.MEMBER, group: { trip: { org_uuid: orgId } } },
            _count: { group_uuid: true },
        });
        const distinctTrips = await this.prisma.groupMember.findMany({
            where: { role: GroupRole.MEMBER, user_uuid: { in: tripsPerUser.filter((t) => t._count.group_uuid >= 2).map((t) => t.user_uuid) }, group: { trip: { org_uuid: orgId } } },
            select: { user_uuid: true, group: { select: { trip_uuid: true } } },
        });
        const tripSets = new Map<string, Set<string>>();
        for (const d of distinctTrips) tripSets.set(d.user_uuid, (tripSets.get(d.user_uuid) ?? new Set()).add(d.group.trip_uuid!));
        const repeat = [...tripSets.values()].filter((s) => s.size >= 2).length;

        const meetings: MeetingToday[] = [];
        for (const t of soonTrips.filter((x) => statusOf(x) === 'ongoing')) {
            for (const g of t.groups) {
                const mp = g.meeting_point;
                if (!mp) continue;
                // Today's meetings: no time set, or within the last 6 hours and the next 18.
                if (mp.meet_at && (mp.meet_at.getTime() < now.getTime() - 6 * 3_600_000 || mp.meet_at.getTime() > now.getTime() + 18 * 3_600_000)) continue;
                const hc = this.groups.headcountOf(g.members, g.arrivals, mp.meet_at);
                meetings.push({ trip_id: t.id, trip_name: t.name, group_id: g.id, group_name: g.name, meeting_point: mp.name, meet_at: mp.meet_at, here: hc.here, total: hc.total });
            }
        }
        meetings.sort((a, b) => (a.meet_at?.getTime() ?? Infinity) - (b.meet_at?.getTime() ?? Infinity));

        return {
            counts: {
                trips_ongoing: ongoing,
                trips_upcoming: upcoming,
                travellers_season: seasonMembers.length,
                customers: customers.length,
                repeat_customers: repeat,
                open_alerts: alertCount,
                open_requests: requestCount,
                pending_invites: pendingInvites,
            },
            trips: soonTrips.map((t) => ({
                id: t.id,
                name: t.name,
                description: t.description,
                starts_on: toDay(t.starts_on),
                ends_on: toDay(t.ends_on),
                status: statusOf(t),
                group_count: t.groups.length,
                traveller_count: t.groups.reduce((n, g) => n + g.members.filter((m) => isTraveller(m.role)).length, 0),
            })),
            meetings,
            alerts: alerts.data,
            requests: requests.map(toRequestView),
        };
    }
}
