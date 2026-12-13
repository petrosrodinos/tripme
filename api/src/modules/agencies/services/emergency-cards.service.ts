import { ForbiddenException, Injectable } from '@nestjs/common';
import { GroupRole, type EmergencyCard } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { ErrorCodes } from '@/shared/config/error-codes';
import { nameOf } from '@/modules/groups/services/groups.service';
import { TripAccessService } from './trip-access.service';
import { isRunning } from '../utils/trip-dates.utils';
import type { EmergencyCardDto } from '../dto/workspace.dto';
import type { EmergencyCardView, TravellerCardView } from '../interfaces/workspace.interface';

const EMPTY: EmergencyCardView = {
    full_name: null,
    insurance_provider: null,
    insurance_policy: null,
    insurance_phone: null,
    allergies: null,
    medications: null,
    medical_notes: null,
    blood_type: null,
    emergency_contact_name: null,
    emergency_contact_phone: null,
    updated_at: null,
};

/** The traveller's emergency card (spec §12.10): theirs to fill in; their trip's staff can read it only while the trip runs. */
@Injectable()
export class EmergencyCardsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly access: TripAccessService,
    ) {}

    async mine(userId: string): Promise<EmergencyCardView> {
        const card = await this.prisma.emergencyCard.findUnique({ where: { user_uuid: userId } });
        return card ? toView(card) : EMPTY;
    }

    async save(userId: string, dto: EmergencyCardDto): Promise<EmergencyCardView> {
        const data = { ...dto };
        const card = await this.prisma.emergencyCard.upsert({ where: { user_uuid: userId }, create: { user_uuid: userId, ...data }, update: data });
        return toView(card);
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
            card: m.user.emergency_card ? toView(m.user.emergency_card) : null,
        }));
    }
}

const toView = (c: EmergencyCard): EmergencyCardView => ({
    full_name: c.full_name,
    insurance_provider: c.insurance_provider,
    insurance_policy: c.insurance_policy,
    insurance_phone: c.insurance_phone,
    allergies: c.allergies,
    medications: c.medications,
    medical_notes: c.medical_notes,
    blood_type: c.blood_type,
    emergency_contact_name: c.emergency_contact_name,
    emergency_contact_phone: c.emergency_contact_phone,
    updated_at: c.updated_at,
});
