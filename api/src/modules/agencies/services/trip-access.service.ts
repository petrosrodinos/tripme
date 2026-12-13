import { Injectable, NotFoundException } from '@nestjs/common';
import { GroupRole, OrgRole, type OrganizationMember, type Trip } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { ErrorCodes } from '@/shared/config/error-codes';
import { AgenciesService } from './agencies.service';

export interface TripAsTraveller {
    trip: Trip;
    /** Trip groups the user is in (empty for staff who aren't in any). */
    groupIds: string[];
    /** The user's role in the agency, when they are its staff. */
    staffRole: OrgRole | null;
}

/** Who may see and change a trip: the agency's staff (owners change it), and the trip's travellers (their own view). */
@Injectable()
export class TripAccessService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly agencies: AgenciesService,
    ) {}

    /** The agency's staff; 404 for anyone else so trip ids don't leak. */
    async staff(userId: string, tripId: string): Promise<{ trip: Trip; member: OrganizationMember }> {
        const trip = await this.prisma.trip.findUnique({ where: { id: tripId } });
        if (!trip) throw new NotFoundException('Trip not found');
        const member = await this.agencies.assertStaff(trip.org_uuid, userId).catch(() => {
            throw new NotFoundException('Trip not found');
        });
        return { trip, member };
    }

    async owner(userId: string, tripId: string) {
        const res = await this.staff(userId, tripId);
        await this.agencies.assertOwner(res.trip.org_uuid, userId);
        return res;
    }

    /** A traveller (or guide) in one of the trip's groups, or the agency's staff. */
    async traveller(userId: string, tripId: string): Promise<TripAsTraveller> {
        const trip = await this.prisma.trip.findUnique({ where: { id: tripId } });
        const notOnTrip = new NotFoundException({ message: 'Trip not found', code: ErrorCodes.Agencies.NOT_ON_TRIP });
        if (!trip) throw notOnTrip;
        const [memberships, staff] = await Promise.all([
            this.prisma.groupMember.findMany({ where: { user_uuid: userId, group: { trip_uuid: tripId } }, select: { group_uuid: true } }),
            this.prisma.organizationMember.findUnique({ where: { org_uuid_user_uuid: { org_uuid: trip.org_uuid, user_uuid: userId } } }),
        ]);
        if (!memberships.length && !staff) throw notOnTrip;
        return { trip, groupIds: memberships.map((m) => m.group_uuid), staffRole: staff?.role ?? null };
    }

    /** Travellers of the trip, or of one of its groups. */
    async travellerIds(tripId: string, groupId?: string | null): Promise<string[]> {
        const rows = await this.prisma.groupMember.findMany({
            where: { role: GroupRole.MEMBER, group: groupId ? { id: groupId, trip_uuid: tripId } : { trip_uuid: tripId } },
            select: { user_uuid: true },
        });
        return [...new Set(rows.map((r) => r.user_uuid))];
    }

    /** Who acts on a trip's alerts: the group's guides (all guides of the trip without a group) and the agency's owners. */
    async responderIds(trip: Pick<Trip, 'id' | 'org_uuid'>, groupId?: string | null): Promise<string[]> {
        const [guides, owners] = await Promise.all([
            this.prisma.groupMember.findMany({
                where: { role: GroupRole.GUIDE, group: groupId ? { id: groupId } : { trip_uuid: trip.id } },
                select: { user_uuid: true },
            }),
            this.prisma.organizationMember.findMany({ where: { org_uuid: trip.org_uuid, role: OrgRole.OWNER }, select: { user_uuid: true } }),
        ]);
        return [...new Set([...guides, ...owners].map((r) => r.user_uuid))];
    }
}
