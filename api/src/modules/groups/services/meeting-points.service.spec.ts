import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { MeetingPointsService } from './meeting-points.service';

jest.mock('@/modules/notifications/notifications.service', () => ({ NotificationsService: class {} }));

const GROUP = 'g1';
const row = {
    group_uuid: GROUP,
    name: 'Castle gate',
    lat: 38.71,
    lng: -9.13,
    address: null,
    place_id: null,
    google_place_id: null,
    meet_at: null,
    set_by_uuid: 'ana',
    updated_at: new Date(),
    set_by: { id: 'ana', display_name: 'Ana', email: 'a@x.io' },
};

function setup() {
    const prisma = {
        groupMeetingPoint: { upsert: jest.fn().mockResolvedValue(row), deleteMany: jest.fn().mockResolvedValue({ count: 1 }), findUnique: jest.fn().mockResolvedValue(null) },
        groupMember: { findUnique: jest.fn().mockResolvedValue(null) },
        travelGroup: { findUnique: jest.fn().mockResolvedValue({ name: 'Lisbon', members: [{ user: { push_subscriptions: [{ id: 's1' }] } }] }) },
    };
    const groups = {
        access: jest.fn().mockResolvedValue({ groupId: GROUP, tripId: null, member: { role: 'MEMBER' }, staffRole: null }),
        assertManager: jest.fn().mockResolvedValue({}),
    };
    const realtime = { broadcast: jest.fn() };
    const notifications = { sendTo: jest.fn().mockResolvedValue('sent') };
    const arrivals = { reset: jest.fn() };
    return {
        service: new MeetingPointsService(prisma as never, groups as never, realtime as never, notifications as never, arrivals as never),
        prisma,
        groups,
        realtime,
        notifications,
        arrivals,
    };
}

describe('MeetingPointsService', () => {
    it('lets any member set it, broadcasts it and pushes to the other members', async () => {
        const { service, groups, realtime, notifications, prisma } = setup();
        const view = await service.set('ana', GROUP, { name: 'Castle gate', lat: 38.71, lng: -9.13 });
        expect(groups.access).toHaveBeenCalledWith(GROUP, 'ana');
        expect(prisma.groupMeetingPoint.upsert).toHaveBeenCalledWith(expect.objectContaining({ where: { group_uuid: GROUP } }));
        expect(view).toMatchObject({ name: 'Castle gate', set_by: { user_id: 'ana', name: 'Ana' } });
        expect(realtime.broadcast).toHaveBeenCalledWith(GROUP, 'meeting_point', { meeting_point: view });
        // The push is sent in the background, to everyone but the setter (filtered in the query).
        await new Promise((r) => setImmediate(r));
        expect(prisma.travelGroup.findUnique.mock.calls[0][0].select.members.where).toEqual({ NOT: { user_uuid: 'ana' } });
        expect(notifications.sendTo).toHaveBeenCalledWith({ id: 's1' }, expect.objectContaining({ url: `/groups/${GROUP}`, tag: `group-meeting-${GROUP}` }));
    });

    it('lets whoever set it clear it for everyone', async () => {
        const { service, realtime, prisma } = setup();
        prisma.groupMeetingPoint.findUnique.mockResolvedValue({ set_by_uuid: 'ana' });
        await service.clear('ana', GROUP);
        expect(realtime.broadcast).toHaveBeenCalledWith(GROUP, 'meeting_point', { meeting_point: null });
    });

    it('stops other members changing or clearing it while its creator is in the group', async () => {
        const { service, realtime, prisma } = setup();
        prisma.groupMeetingPoint.findUnique.mockResolvedValue({ set_by_uuid: 'ana' });
        prisma.groupMember.findUnique.mockResolvedValue({ id: 'm-ana' });
        await expect(service.clear('ben', GROUP)).rejects.toBeInstanceOf(ForbiddenException);
        await expect(service.set('ben', GROUP, { name: 'Elsewhere', lat: 1, lng: 1 })).rejects.toBeInstanceOf(ForbiddenException);
        expect(prisma.groupMeetingPoint.upsert).not.toHaveBeenCalled();
        expect(realtime.broadcast).not.toHaveBeenCalled();
    });

    it('lets anyone take it over once its creator has left', async () => {
        const { service, prisma } = setup();
        prisma.groupMeetingPoint.findUnique.mockResolvedValue({ set_by_uuid: 'ana' });
        prisma.groupMember.findUnique.mockResolvedValue(null);
        await service.set('ben', GROUP, { name: 'Elsewhere', lat: 1, lng: 1 });
        expect(prisma.groupMeetingPoint.upsert).toHaveBeenCalled();
    });

    it('404s when there is nothing to clear', async () => {
        const { service, prisma, realtime } = setup();
        prisma.groupMeetingPoint.deleteMany.mockResolvedValue({ count: 0 });
        await expect(service.clear('ben', GROUP)).rejects.toBeInstanceOf(NotFoundException);
        expect(realtime.broadcast).not.toHaveBeenCalled();
    });

    describe('agency trip groups', () => {
        const asTrip = (groups: { access: jest.Mock }) => groups.access.mockResolvedValue({ groupId: GROUP, tripId: 't1', member: null, staffRole: 'GUIDE' });

        it('only staff set it; a new place starts the headcount over', async () => {
            const { service, groups, prisma, arrivals } = setup();
            asTrip(groups);
            prisma.groupMeetingPoint.findUnique.mockResolvedValue({ lat: 1, lng: 1, set_by_uuid: 'other-guide' });
            await service.set('guide', GROUP, { name: 'Bus', lat: 38.71, lng: -9.13, meet_at: '2026-05-14T15:00:00.000Z' });
            expect(groups.assertManager).toHaveBeenCalledWith(GROUP, 'guide');
            expect(prisma.groupMeetingPoint.upsert.mock.calls[0][0].update.meet_at).toEqual(new Date('2026-05-14T15:00:00.000Z'));
            expect(arrivals.reset).toHaveBeenCalledWith(GROUP);
        });

        it('a new time at the same place keeps who is already there', async () => {
            const { service, groups, prisma, arrivals } = setup();
            asTrip(groups);
            prisma.groupMeetingPoint.findUnique.mockResolvedValue({ lat: 38.71, lng: -9.13 });
            await service.set('guide', GROUP, { name: 'Castle gate', lat: 38.71, lng: -9.13 });
            expect(arrivals.reset).not.toHaveBeenCalled();
        });

        it('travellers cannot set it', async () => {
            const { service, groups, prisma } = setup();
            asTrip(groups);
            groups.assertManager.mockRejectedValue(new ForbiddenException());
            await expect(service.set('ana', GROUP, { name: 'Elsewhere', lat: 1, lng: 1 })).rejects.toBeInstanceOf(ForbiddenException);
            expect(prisma.groupMeetingPoint.upsert).not.toHaveBeenCalled();
        });
    });
});
