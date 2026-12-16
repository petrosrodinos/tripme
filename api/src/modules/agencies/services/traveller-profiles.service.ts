import { Injectable } from '@nestjs/common';
import type { EmergencyCard, Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { toDate, toDay } from '../utils/trip-dates.utils';
import type { TravellerProfileDto } from '../dto/traveller-profile.dto';
import type { TravellerProfileView } from '../interfaces/workspace.interface';

/** The text fields of a profile (everything but the date of birth). */
const TEXT_FIELDS = [
    'full_name',
    'nationality',
    'preferred_language',
    'blood_type',
    'allergies',
    'medications',
    'dietary',
    'medical_notes',
    'insurance_provider',
    'insurance_policy',
    'insurance_phone',
    'emergency_contact_name',
    'emergency_contact_relation',
    'emergency_contact_phone',
] as const;

export const EMPTY_PROFILE: TravellerProfileView = {
    full_name: null,
    date_of_birth: null,
    nationality: null,
    preferred_language: null,
    blood_type: null,
    allergies: null,
    medications: null,
    dietary: null,
    medical_notes: null,
    insurance_provider: null,
    insurance_policy: null,
    insurance_phone: null,
    emergency_contact_name: null,
    emergency_contact_relation: null,
    emergency_contact_phone: null,
    updated_at: null,
};

export const toProfileView = (c: EmergencyCard | null | undefined): TravellerProfileView => {
    if (!c) return EMPTY_PROFILE;
    const view = { ...EMPTY_PROFILE, date_of_birth: c.date_of_birth ? toDay(c.date_of_birth) : null, updated_at: c.updated_at };
    for (const f of TEXT_FIELDS) view[f] = c[f];
    return view;
};

/** Profile columns as written to the database (usable to create or to update). */
type ProfileData = Partial<Omit<Prisma.EmergencyCardUncheckedCreateInput, 'id' | 'user_uuid' | 'updated_at'>>;

/** The fields a request sets (undefined = leave as is, null = clear). */
const toData = (dto: TravellerProfileDto): ProfileData => {
    const data: ProfileData = {};
    for (const f of TEXT_FIELDS) if (dto[f] !== undefined) data[f] = dto[f];
    if (dto.date_of_birth !== undefined) data.date_of_birth = dto.date_of_birth === null ? null : toDate(dto.date_of_birth);
    return data;
};

type CustomerRef = { id: string; user_uuid: string | null; profile_uuid: string | null };

/**
 * The one record of a person's emergency and health details (`emergency_cards`).
 *
 * The traveller edits it from their account; an agency edits it through its customer. Both go through here,
 * so there is a single copy: a customer with an account points at that account's card, a customer without
 * one gets a card of their own which the account adopts (see `link`) when the person signs up.
 */
@Injectable()
export class TravellerProfilesService {
    constructor(private readonly prisma: PrismaService) {}

    // ───────────── The traveller's own ─────────────

    async mine(userId: string): Promise<TravellerProfileView> {
        return toProfileView(await this.prisma.emergencyCard.findUnique({ where: { user_uuid: userId } }));
    }

    async saveMine(userId: string, dto: TravellerProfileDto): Promise<TravellerProfileView> {
        const data = toData(dto);
        const card = await this.prisma.emergencyCard.upsert({ where: { user_uuid: userId }, create: { user_uuid: userId, ...data }, update: data });
        return toProfileView(card);
    }

    // ───────────── An agency's customer ─────────────

    /** The customer's profile: their own card if they have an account, else the one the agency keeps for them. */
    async forCustomer(c: CustomerRef): Promise<TravellerProfileView> {
        const card = c.profile_uuid
            ? await this.prisma.emergencyCard.findUnique({ where: { id: c.profile_uuid } })
            : c.user_uuid
              ? await this.prisma.emergencyCard.findUnique({ where: { user_uuid: c.user_uuid } })
              : null;
        return toProfileView(card);
    }

    /** Sets the given fields on the customer's profile, creating it when there is none yet. */
    async saveForCustomer(c: CustomerRef, dto: TravellerProfileDto | undefined): Promise<void> {
        const data = dto ? toData(dto) : {};
        if (!Object.keys(data).length) return;
        const existing = c.profile_uuid
            ? await this.prisma.emergencyCard.findUnique({ where: { id: c.profile_uuid }, select: { id: true } })
            : c.user_uuid
              ? await this.prisma.emergencyCard.findUnique({ where: { user_uuid: c.user_uuid }, select: { id: true } })
              : null;
        if (existing) {
            await this.prisma.emergencyCard.update({ where: { id: existing.id }, data });
            if (existing.id !== c.profile_uuid) await this.prisma.agencyCustomer.update({ where: { id: c.id }, data: { profile_uuid: existing.id } });
            return;
        }
        const card = await this.prisma.emergencyCard.create({ data: { user_uuid: c.user_uuid, ...data } });
        await this.prisma.agencyCustomer.update({ where: { id: c.id }, data: { profile_uuid: card.id } });
    }

    /**
     * The customer now has an account: their profile becomes the account's card, so it is one record from here on.
     * No card yet on the account: the customer's own adopts it. Both exist: gaps in the account's card are filled
     * from the customer's (nothing the traveller wrote is overwritten) and the leftover is removed.
     */
    async link(customerId: string, userId: string): Promise<void> {
        const customer = await this.prisma.agencyCustomer.findUnique({ where: { id: customerId }, select: { profile_uuid: true } });
        const own = customer?.profile_uuid ? await this.prisma.emergencyCard.findUnique({ where: { id: customer.profile_uuid } }) : null;
        const account = await this.prisma.emergencyCard.findUnique({ where: { user_uuid: userId } });
        if (own && own.id === account?.id) return;
        if (!own) {
            if (account) await this.prisma.agencyCustomer.update({ where: { id: customerId }, data: { profile_uuid: account.id } });
            return;
        }
        if (own.user_uuid && own.user_uuid !== userId) return; // someone else's card: leave it alone
        if (!account) {
            await this.prisma.emergencyCard.update({ where: { id: own.id }, data: { user_uuid: userId } });
            return;
        }
        const fill: ProfileData = {};
        for (const f of TEXT_FIELDS) if (account[f] == null && own[f] != null) fill[f] = own[f];
        if (account.date_of_birth == null && own.date_of_birth != null) fill.date_of_birth = own.date_of_birth;
        await this.prisma.$transaction(async (tx) => {
            if (Object.keys(fill).length) await tx.emergencyCard.update({ where: { id: account.id }, data: fill });
            await tx.agencyCustomer.updateMany({ where: { profile_uuid: own.id }, data: { profile_uuid: account.id } });
            await tx.emergencyCard.delete({ where: { id: own.id } });
        });
    }
}
