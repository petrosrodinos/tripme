import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ArrivalsService } from './arrivals.service';

const GROUP = 'g1';
const MEET = { lat: 38.0, lng: 23.7 };

function setup() {
    const prisma = {
        groupMember: {
            findMany: jest.fn().mockResolvedValue([]),
            findUnique: jest.fn().mockResolvedValue({ role: 'MEMBER' }),
        },
        groupArrival: {
            createMany: jest.fn().mockResolvedValue({ count: 1 }),
            upsert: jest.fn().mockResolvedValue({}),
            deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
            findMany: jest.fn().mockResolvedValue([]),
        },
        groupMeetingPoint: { findUnique: jest.fn().mockResolvedValue({ meet_at: null }) },
    };
    const groups = {
        assertManager: jest.fn().mockResolvedValue({ tripId: 't1', staffRole: 'GUIDE' }),
        get: jest.fn().mockResolvedValue({ id: GROUP }),
        headcountOf: jest.fn().mockReturnValue({ meet_at: null, here: 1, total: 2 }),
    };
    const realtime = { broadcast: jest.fn() };
    return { service: new ArrivalsService(prisma as never, groups as never, realtime as never), prisma, groups, realtime };
}

describe('ArrivalsService', () => {
    it('counts a sharing traveller who comes within reach of the meeting point, and tells staff only', async () => {
        const { service, prisma, realtime } = setup();
        prisma.groupMember.findMany.mockResolvedValue([{ group_uuid: GROUP, group: { meeting_point: MEET } }]);
        await service.onLocation('ana', { lat: 38.0003, lng: 23.7 }, [GROUP]); // ~33 m away
        expect(prisma.groupArrival.createMany).toHaveBeenCalledWith({ data: [{ group_uuid: GROUP, user_uuid: 'ana', source: 'AUTO' }], skipDuplicates: true });
        const [groupId, event, data, filter] = realtime.broadcast.mock.calls[0];
        expect([groupId, event]).toEqual([GROUP, 'headcount']);
        expect(data).toMatchObject({ user_id: 'ana', headcount: { here: 1, total: 2 } });
        expect(filter({ staff: false })).toBe(false);
        expect(filter({ staff: true })).toBe(true);
    });

    it('does not count a traveller still far away', async () => {
        const { service, prisma, realtime } = setup();
        prisma.groupMember.findMany.mockResolvedValue([{ group_uuid: GROUP, group: { meeting_point: MEET } }]);
        await service.onLocation('ana', { lat: 38.01, lng: 23.7 }, [GROUP]); // ~1.1 km away
        expect(prisma.groupArrival.createMany).not.toHaveBeenCalled();
        expect(realtime.broadcast).not.toHaveBeenCalled();
    });

    it('does not announce a traveller counted already', async () => {
        const { service, prisma, realtime } = setup();
        prisma.groupMember.findMany.mockResolvedValue([{ group_uuid: GROUP, group: { meeting_point: MEET } }]);
        prisma.groupArrival.createMany.mockResolvedValue({ count: 0 });
        await service.onLocation('ana', MEET, [GROUP]);
        expect(realtime.broadcast).not.toHaveBeenCalled();
    });

    it('lets a guide tick and untick a traveller', async () => {
        const { service, prisma } = setup();
        await service.mark('guide', GROUP, 'ben', true);
        expect(prisma.groupArrival.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ user_uuid: 'ben', source: 'MANUAL', marked_by_uuid: 'guide' }) }));
        await service.mark('guide', GROUP, 'ben', false);
        expect(prisma.groupArrival.deleteMany).toHaveBeenCalledWith({ where: { group_uuid: GROUP, user_uuid: 'ben' } });
    });

    it('only counts travellers, in trip groups', async () => {
        const { service, prisma, groups } = setup();
        prisma.groupMember.findUnique.mockResolvedValue({ role: 'GUIDE' });
        await expect(service.mark('guide', GROUP, 'other-guide', true)).rejects.toBeInstanceOf(NotFoundException);
        groups.assertManager.mockResolvedValue({ tripId: null });
        await expect(service.mark('owner', GROUP, 'ben', true)).rejects.toBeInstanceOf(BadRequestException);
    });
});
