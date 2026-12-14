import { ForbiddenException, Injectable, Logger, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { OrgRole, PartnerRequestStatus, type PartnerPlace, type Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { ErrorCodes } from '@/shared/config/error-codes';
import { Limits } from '@/shared/config/limits/limits.config';
import { nameOf } from '@/modules/groups/services/groups.service';
import { AgenciesService } from './agencies.service';
import { TripAccessService } from './trip-access.service';
import { TripNotifyService } from './trip-notify.service';
import type { CreatePartnerDto, PartnerInterestDto, UpdatePartnerDto, UpdatePartnerRequestDto } from '../dto/workspace.dto';
import type { PartnerRequestView, PartnerView } from '../interfaces/workspace.interface';

export const REQUEST_INCLUDE = {
    partner: { select: { id: true, name: true } },
    trip: { select: { id: true, name: true } },
    user: { select: { id: true, display_name: true, email: true, phone: true } },
} as const;
type RequestRow = Prisma.PartnerRequestGetPayload<{ include: typeof REQUEST_INCLUDE }>;

/**
 * Paid extras (spec §12.11): partner restaurants, tastings and excursions the agency pins on its
 * travellers' map, and the "Book / Add to my trip" requests travellers send.
 */
@Injectable()
export class PartnersService {
    private readonly logger = new Logger(PartnersService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly agencies: AgenciesService,
        private readonly access: TripAccessService,
        private readonly notify: TripNotifyService,
    ) {}

    async list(userId: string, orgId: string, tripId?: string): Promise<PartnerView[]> {
        await this.agencies.assertStaff(orgId, userId);
        const rows = await this.prisma.partnerPlace.findMany({
            where: { org_uuid: orgId, ...(tripId ? { OR: [{ trip_uuid: tripId }, { trip_uuid: null }] } : {}) },
            include: { _count: { select: { requests: true } } },
            orderBy: [{ active: 'desc' }, { name: 'asc' }],
        });
        return rows.map((r) => toPartnerView(r, r._count.requests));
    }

    async create(userId: string, orgId: string, dto: CreatePartnerDto) {
        await this.agencies.assertStaff(orgId, userId);
        if (dto.trip_id) await this.assertTrip(orgId, dto.trip_id);
        if ((await this.prisma.partnerPlace.count({ where: { org_uuid: orgId } })) >= Limits.agency.maxPartners) {
            throw new UnprocessableEntityException({ message: `An agency can pin at most ${Limits.agency.maxPartners} partner places`, code: ErrorCodes.Agencies.PARTNER_LIMIT_REACHED });
        }
        const row = await this.prisma.partnerPlace.create({
            data: {
                org_uuid: orgId,
                trip_uuid: dto.trip_id ?? null,
                name: dto.name,
                category: dto.category,
                description: dto.description ?? null,
                price_text: dto.price_text ?? null,
                booking_url: dto.booking_url ?? null,
                lat: dto.lat,
                lng: dto.lng,
                address: dto.address ?? null,
                active: dto.active ?? true,
            },
        });
        return toPartnerView(row, 0);
    }

    async update(userId: string, orgId: string, id: string, dto: UpdatePartnerDto) {
        await this.agencies.assertStaff(orgId, userId);
        await this.find(orgId, id);
        if (dto.trip_id) await this.assertTrip(orgId, dto.trip_id);
        const row = await this.prisma.partnerPlace.update({
            where: { id },
            data: {
                trip_uuid: dto.trip_id,
                name: dto.name,
                category: dto.category,
                description: dto.description,
                price_text: dto.price_text,
                booking_url: dto.booking_url,
                lat: dto.lat,
                lng: dto.lng,
                address: dto.address,
                active: dto.active,
            },
            include: { _count: { select: { requests: true } } },
        });
        return toPartnerView(row, row._count.requests);
    }

    async remove(userId: string, orgId: string, id: string) {
        await this.agencies.assertStaff(orgId, userId);
        await this.find(orgId, id);
        await this.prisma.partnerPlace.delete({ where: { id } });
        return { deleted: true };
    }

    async requests(userId: string, orgId: string, status?: PartnerRequestStatus): Promise<PartnerRequestView[]> {
        await this.agencies.assertStaff(orgId, userId);
        const rows = await this.prisma.partnerRequest.findMany({
            where: { partner: { org_uuid: orgId }, ...(status ? { status } : { status: { not: PartnerRequestStatus.CANCELLED } }) },
            include: REQUEST_INCLUDE,
            orderBy: { created_at: 'desc' },
            take: 200,
        });
        return rows.map(toRequestView);
    }

    async updateRequest(userId: string, orgId: string, requestId: string, dto: UpdatePartnerRequestDto) {
        await this.agencies.assertStaff(orgId, userId);
        const req = await this.prisma.partnerRequest.findFirst({ where: { id: requestId, partner: { org_uuid: orgId } }, include: REQUEST_INCLUDE });
        if (!req) throw new NotFoundException('Request not found');
        const row = await this.prisma.partnerRequest.update({ where: { id: requestId }, data: { status: dto.status }, include: REQUEST_INCLUDE });
        const confirmed = dto.status === PartnerRequestStatus.CONFIRMED;
        void this.notify
            .push([req.user_uuid], {
                title: confirmed ? `Booked: ${req.partner.name}` : `Not available: ${req.partner.name}`,
                body: confirmed ? `${req.trip.name}: your request is confirmed.` : `${req.trip.name}: the agency couldn't book this one.`,
                url: `/trip/${req.trip_uuid}`,
                tag: `partner-${req.id}`,
            })
            .catch(() => undefined);
        return toRequestView(row);
    }

    // ───────────── Travellers ─────────────

    /** Partner places shown on a trip: the trip's own and the agency's general ones, active only. */
    async forTrip(orgId: string, tripId: string, userId: string) {
        const rows = await this.prisma.partnerPlace.findMany({
            where: { org_uuid: orgId, active: true, OR: [{ trip_uuid: tripId }, { trip_uuid: null }] },
            include: { requests: { where: { trip_uuid: tripId, user_uuid: userId }, select: { status: true, note: true } } },
            orderBy: { name: 'asc' },
        });
        return rows.map((r) => ({ ...toPartnerView(r, 0), my_request: r.requests[0] ?? null }));
    }

    async requestBooking(userId: string, tripId: string, partnerId: string, dto: PartnerInterestDto) {
        const { trip, groupIds } = await this.access.traveller(userId, tripId);
        if (!groupIds.length) throw new ForbiddenException({ message: "Only the trip's travellers can book extras", code: ErrorCodes.Agencies.NOT_ON_TRIP });
        const partner = await this.prisma.partnerPlace.findFirst({ where: { id: partnerId, org_uuid: trip.org_uuid, active: true, OR: [{ trip_uuid: tripId }, { trip_uuid: null }] } });
        if (!partner) throw new NotFoundException('Partner place not found');
        const row = await this.prisma.partnerRequest.upsert({
            where: { partner_uuid_trip_uuid_user_uuid: { partner_uuid: partnerId, trip_uuid: tripId, user_uuid: userId } },
            create: { partner_uuid: partnerId, trip_uuid: tripId, user_uuid: userId, note: dto.note ?? null },
            update: { note: dto.note ?? null, status: PartnerRequestStatus.REQUESTED },
            include: REQUEST_INCLUDE,
        });
        const owners = await this.prisma.organizationMember.findMany({ where: { org_uuid: trip.org_uuid, role: OrgRole.OWNER }, select: { user_uuid: true } });
        void this.notify
            .push(
                owners.map((o) => o.user_uuid),
                {
                    title: `Booking request · ${partner.name}`,
                    body: `${nameOf(row.user)} (${trip.name})${dto.note ? `: ${dto.note}` : ''}`,
                    url: `/console/partners?agency=${trip.org_uuid}`,
                    tag: `partner-${row.id}`,
                },
            )
            .catch(() => undefined);
        return { request: toRequestView(row), booking_url: partner.booking_url };
    }

    async cancelBooking(userId: string, tripId: string, partnerId: string) {
        await this.access.traveller(userId, tripId);
        await this.prisma.partnerRequest.updateMany({ where: { partner_uuid: partnerId, trip_uuid: tripId, user_uuid: userId }, data: { status: PartnerRequestStatus.CANCELLED } });
        return { cancelled: true };
    }

    private async find(orgId: string, id: string) {
        const row = await this.prisma.partnerPlace.findFirst({ where: { id, org_uuid: orgId } });
        if (!row) throw new NotFoundException('Partner place not found');
        return row;
    }

    private async assertTrip(orgId: string, tripId: string) {
        if (!(await this.prisma.trip.findFirst({ where: { id: tripId, org_uuid: orgId }, select: { id: true } }))) throw new NotFoundException('Trip not found');
    }
}

export const toPartnerView = (r: PartnerPlace, requestCount: number): PartnerView => ({
    id: r.id,
    name: r.name,
    category: r.category,
    description: r.description,
    price_text: r.price_text,
    booking_url: r.booking_url,
    lat: r.lat,
    lng: r.lng,
    address: r.address,
    trip_id: r.trip_uuid,
    active: r.active,
    request_count: requestCount,
});

export const toRequestView = (r: RequestRow): PartnerRequestView => ({
    id: r.id,
    status: r.status,
    note: r.note,
    partner: r.partner,
    trip: r.trip,
    traveller: { id: r.user.id, name: nameOf(r.user) ?? 'Traveller', email: r.user.email, phone: r.user.phone },
    created_at: r.created_at,
});
