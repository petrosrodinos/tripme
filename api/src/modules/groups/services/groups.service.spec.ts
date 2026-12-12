import { NotFoundException } from '@nestjs/common';
import { GroupsService } from './groups.service';

const GROUP = 'g1';

function setup() {
    const tx = { groupMember: { delete: jest.fn(), update: jest.fn() } };
    const prisma = {
        groupMember: {
            findUnique: jest.fn(),
            findMany: jest.fn().mockResolvedValue([]),
            update: jest.fn().mockResolvedValue({}),
            count: jest.fn().mockResolvedValue(0),
        },
        travelGroup: { delete: jest.fn().mockResolvedValue({}), findUniqueOrThrow: jest.fn().mockResolvedValue({ id: GROUP, name: 'G', created_at: new Date(), members: [], invites: [] }) },
        groupInvite: { findMany: jest.fn().mockResolvedValue([]) },
        userLocation: { deleteMany: jest.fn().mockResolvedValue({ count: 1 }) },
        $transaction: jest.fn().mockImplementation((fn: (t: typeof tx) => unknown) => fn(tx)),
    };
    const realtime = { broadcast: jest.fn(), disconnectUser: jest.fn(), closeGroup: jest.fn(), notifyUsers: jest.fn() };
    return { service: new GroupsService(prisma as never, realtime as never), prisma, tx, realtime };
}

const member = (id: string, user: string, role: 'OWNER' | 'MEMBER', sharing = false) => ({
    id,
    group_uuid: GROUP,
    user_uuid: user,
    role,
    sharing_enabled: sharing,
    joined_at: new Date(),
    user: { display_name: null, email: `${user}@example.com`, location: null },
});

describe('GroupsService', () => {
    it('hides groups the caller is not in (404)', async () => {
        const { service, prisma } = setup();
        prisma.groupMember.findUnique.mockResolvedValue(null);
        await expect(service.get('stranger', GROUP)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('an owner leaving hands ownership to the longest-standing member', async () => {
        const { service, prisma, tx, realtime } = setup();
        prisma.groupMember.findUnique.mockResolvedValueOnce(member('m-owner', 'owner', 'OWNER'));
        prisma.groupMember.findMany.mockResolvedValueOnce([member('m-2', 'second', 'MEMBER'), member('m-3', 'third', 'MEMBER')]);
        await service.leave('owner', GROUP);
        expect(tx.groupMember.delete).toHaveBeenCalledWith({ where: { id: 'm-owner' } });
        expect(tx.groupMember.update).toHaveBeenCalledWith({ where: { id: 'm-2' }, data: { role: 'OWNER' } });
        expect(realtime.disconnectUser).toHaveBeenCalledWith(GROUP, 'owner', 'left');
        expect(prisma.travelGroup.delete).not.toHaveBeenCalled();
    });

    it('the last member leaving deletes the group', async () => {
        const { service, prisma, realtime } = setup();
        prisma.groupMember.findUnique.mockResolvedValueOnce(member('m-1', 'only', 'OWNER'));
        prisma.groupMember.findMany.mockResolvedValueOnce([]);
        await service.leave('only', GROUP);
        expect(prisma.travelGroup.delete).toHaveBeenCalledWith({ where: { id: GROUP } });
        expect(realtime.closeGroup).toHaveBeenCalledWith(GROUP, 'left');
    });

    it('turning sharing off deletes the stored position when no other group gets it', async () => {
        const { service, prisma } = setup();
        prisma.groupMember.findUnique.mockResolvedValue(member('m-1', 'u1', 'MEMBER', true));
        prisma.groupMember.findMany.mockResolvedValueOnce([]); // still-sharing lookup
        await service.setSharing('u1', GROUP, false);
        expect(prisma.userLocation.deleteMany).toHaveBeenCalledWith({ where: { user_uuid: { in: ['u1'] } } });
    });

    it('turning sharing off keeps the position while another group still gets it', async () => {
        const { service, prisma } = setup();
        prisma.groupMember.findUnique.mockResolvedValue(member('m-1', 'u1', 'MEMBER', true));
        prisma.groupMember.findMany.mockResolvedValueOnce([{ user_uuid: 'u1' }]);
        await service.setSharing('u1', GROUP, false);
        expect(prisma.userLocation.deleteMany).not.toHaveBeenCalled();
    });

    it('only exposes a location for members who share it', () => {
        const { service } = setup();
        const loc = { lat: 1, lng: 2, accuracy: null, heading: null, updated_at: new Date() };
        const base = { user: { display_name: null, email: 'ana@example.com', location: loc } };
        expect(service.toMemberView({ ...member('a', 'a', 'MEMBER', false), ...base } as never).location).toBeNull();
        const shared = service.toMemberView({ ...member('b', 'b', 'MEMBER', true), ...base } as never);
        expect(shared.location).toMatchObject({ lat: 1, lng: 2 });
        expect(shared.name).toBe('ana');
    });
});
