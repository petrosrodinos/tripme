import { ForbiddenException, Injectable } from '@nestjs/common';
import { GroupRole } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { ErrorCodes } from '@/shared/config/error-codes';
import { nameOf } from '@/modules/groups/services/groups.service';
import { TripAccessService } from './trip-access.service';
import { TravellerProfilesService, toProfileView } from './traveller-profiles.service';
import { isRunning } from '../utils/trip-dates.utils';
import type { TravellerProfileDto } from '../dto/traveller-profile.dto';
import type { TravellerCardView, TravellerProfileView } from '../interfaces/workspace.interface';

/** The traveller's emergency card (spec §12.10): theirs to fill in; their trip's staff can read it only while the trip runs. */
@Injectable()
export class EmergencyCardsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly access: TripAccessService,
        private readonly profiles: TravellerProfilesService,
    ) {}

    mine(userId: string): Promise<TravellerProfileView> {
        return this.profiles.mine(userId);
    }

    save(userId: string, dto: TravellerProfileDto): Promise<TravellerProfileView> {
        return this.profiles.saveMine(userId, dto);
    }

    async forTrip(userId: string, tripId: string): Promise<TravellerCardView[]> {
        const { trip } = await this.access.staff(userId, tripId);
        if (!isRunning(trip)) throw new ForbiddenException({ message: 'Emergency cards are visible only while the trip runs', code: ErrorCodes.Agencies.TRIP_NOT_RUNNING });
        const members = await this.prisma.groupMember.findMany({
            where: { role: GroupRole.MEMBER, group: { trip_uuid: tripId } },
            select: { group: { select: { name: true } }, user: { select: { id: true, display_name: true, email: true, phone: true, emergency_card: true } } },
            orderBy: { joined_at: 'asc' },
        });
        return members.map((m) => ({
            user_id: m.user.id,
            name: m.user.emergency_card?.full_name ?? nameOf(m.user) ?? 'Traveller',
            phone: m.user.phone,
            group_name: m.group.name,
            card: m.user.emergency_card ? toProfileView(m.user.emergency_card) : null,
        }));
    }
}
