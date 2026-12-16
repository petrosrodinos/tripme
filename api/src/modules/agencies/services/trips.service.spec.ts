import { BadRequestException } from '@nestjs/common';
import { TripsService } from './trips.service';

const ORG = 'o1';
const TRIP = 't1';

function setup() {
    const trip = { id: TRIP, org_uuid: ORG, name: 'Crete', starts_on: new Date('2026-05-12T00:00:00Z'), ends_on: new Date('2026-05-18T00:00:00Z') };
    const prisma = {
        trip: {
            create: jest.fn().mockResolvedValue(trip),
            findUnique: jest.fn().mockImplementation(({ include }) => Promise.resolve(include ? { ...trip, organization: { id: ORG, name: 'Aegean Tours' }, groups: [] } : trip)),
            update: jest.fn(),
        },
        travelGroup: { count: jest.fn().mockResolvedValue(0), create: jest.fn() },
        organizationMember: { findMany: jest.fn().mockResolvedValue([]) },
        groupMember: { findMany: jest.fn().mockResolvedValue([]), updateMany: jest.fn() },
    };
    const agencies = { assertStaff: jest.fn().mockResolvedValue({ role: 'OWNER' }), assertOwner: jest.fn().mockResolvedValue({ role: 'OWNER' }) };
    const groups = { clearLocationsIfNotSharing: jest.fn(), broadcastMember: jest.fn(), headcountOf: jest.fn(), joinUrl: jest.fn() };
    return { service: new TripsService(prisma as never, agencies as never, groups as never), prisma, agencies, groups };
}

describe('TripsService', () => {
    it('stores the days as dates and checks they make sense', async () => {
        const { service, prisma } = setup();
        await service.create('me', ORG, { name: 'Crete', starts_on: '2026-05-12', ends_on: '2026-05-18' });
        expect(prisma.trip.create).toHaveBeenCalledWith({
            data: { org_uuid: ORG, name: 'Crete', description: null, starts_on: new Date('2026-05-12T00:00:00Z'), ends_on: new Date('2026-05-18T00:00:00Z') },
        });
        await expect(service.create('me', ORG, { name: 'X', starts_on: '2026-05-18', ends_on: '2026-05-12' })).rejects.toBeInstanceOf(BadRequestException);
        await expect(service.create('me', ORG, { name: 'X', starts_on: '2026-01-01', ends_on: '2026-12-31' })).rejects.toBeInstanceOf(BadRequestException);
    });

    it("a group's guides must be the agency's staff", async () => {
        const { service, prisma } = setup();
        prisma.organizationMember.findMany.mockResolvedValue([{ user_uuid: 'guide-1' }]);
        await expect(service.createGroup('me', TRIP, { name: 'Bus 1', guide_ids: ['guide-1', 'stranger'] })).rejects.toMatchObject({ response: { code: 'AGENCY_NOT_STAFF' } });
        await service.createGroup('me', TRIP, { name: 'Bus 1', guide_ids: ['guide-1'] });
        expect(prisma.travelGroup.create).toHaveBeenCalledWith({
            data: { name: 'Bus 1', trip_uuid: TRIP, created_by_uuid: 'me', members: { create: [{ user_uuid: 'guide-1', role: 'GUIDE' }] } },
        });
    });

    it('turns location sharing off once a trip is over', async () => {
        const { service, prisma, groups } = setup();
        prisma.groupMember.findMany.mockResolvedValue([{ id: 'm1', user_uuid: 'ana', group_uuid: 'g1' }]);
        await service.endFinishedTrips();
        expect(prisma.groupMember.updateMany).toHaveBeenCalledWith({ where: { id: { in: ['m1'] } }, data: { sharing_enabled: false } });
        expect(groups.clearLocationsIfNotSharing).toHaveBeenCalledWith(['ana']);
        expect(groups.broadcastMember).toHaveBeenCalledWith('g1', 'ana');
    });
});
