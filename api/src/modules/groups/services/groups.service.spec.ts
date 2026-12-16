import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { GroupsService } from './groups.service';

const GROUP = 'g1';
const TRIP = 't1';
const ORG = 'o1';

function setup() {
    const tx = { groupMember: { delete: jest.fn(), update: jest.fn() }, groupArrival: { deleteMany: jest.fn() } };
    const prisma = {
        groupMember: {
            findUnique: jest.fn(),
            findMany: jest.fn().mockResolvedValue([]),
            update: jest.fn().mockResolvedValue({}),
            count: jest.fn().mockResolvedValue(0),
        },
        organizationMember: { findUnique: jest.fn().mockResolvedValue(null) },
        groupArrival: { findUnique: jest.fn().mockResolvedValue(null) },
        travelGroup: {
            findUnique: jest.fn(),
            deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
            findUniqueOrThrow: jest.fn().mockResolvedValue({ id: GROUP, name: 'G', created_at: new Date(), members: [], invites: [], arrivals: [], meeting_point: null, trip: null }),
        },
        groupInvite: { findMany: jest.fn().mockResolvedValue([]) },
        userLocation: { deleteMany: jest.fn().mockResolvedValue({ count: 1 }) },
        $transaction: jest.fn().mockImplementation((fn: (t: typeof tx) => unknown) => fn(tx)),
    };
    const realtime = { broadcast: jest.fn(), disconnectUser: jest.fn(), closeGroup: jest.fn(), notifyUsers: jest.fn() };
    const config = { get: jest.fn().mockReturnValue('https://app.example.com') };
    return { service: new GroupsService(prisma as never, realtime as never, config as never), prisma, tx, realtime };
}

const member = (id: string, user: string, role: 'OWNER' | 'MEMBER' | 'GUIDE', sharing = false) => ({
    id,
    group_uuid: GROUP,
    user_uuid: user,
    role,
    sharing_enabled: sharing,
    joined_at: new Date(),
    user: { display_name: null, email: `${user}@example.com`, phone: `+30690000${user.length}`, location: null },
});

/** Access lookup: the caller's membership (if any) in a group that is (or isn't) part of a trip. */
const accessRow = (caller: ReturnType<typeof member> | null, trip = false) => ({ id: GROUP, trip_uuid: trip ? TRIP : null, trip: trip ? { org_uuid: ORG } : null, members: caller ? [caller] : [] });

describe('GroupsService', () => {
    it('hides groups the caller is not in (404)', async () => {
        const { service, prisma } = setup();
        prisma.travelGroup.findUnique.mockResolvedValue(accessRow(null));
        await expect(service.get('stranger', GROUP)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('an owner leaving hands ownership to the longest-standing member', async () => {
        const { service, prisma, tx, realtime } = setup();
        prisma.groupMember.findUnique.mockResolvedValueOnce(member('m-owner', 'owner', 'OWNER'));
        prisma.travelGroup.findUnique.mockResolvedValue({ trip_uuid: null });
        prisma.groupMember.findMany.mockResolvedValueOnce([member('m-2', 'second', 'MEMBER'), member('m-3', 'third', 'MEMBER')]);
        prisma.groupMember.findUnique.mockResolvedValue({ ...member('m-2', 'second', 'OWNER'), group: { trip_uuid: null } });
        await service.leave('owner', GROUP);
        expect(tx.groupMember.delete).toHaveBeenCalledWith({ where: { id: 'm-owner' } });
        expect(tx.groupMember.update).toHaveBeenCalledWith({ where: { id: 'm-2' }, data: { role: 'OWNER' } });
        expect(realtime.disconnectUser).toHaveBeenCalledWith(GROUP, 'owner', 'left');
        expect(prisma.travelGroup.deleteMany).not.toHaveBeenCalled();
    });

    it('the last member leaving deletes the group', async () => {
        const { service, prisma, realtime } = setup();
        prisma.groupMember.findUnique.mockResolvedValueOnce(member('m-1', 'only', 'OWNER'));
        prisma.travelGroup.findUnique.mockResolvedValue({ trip_uuid: null });
        prisma.groupMember.findMany.mockResolvedValueOnce([]);
        await service.leave('only', GROUP);
        expect(prisma.travelGroup.deleteMany).toHaveBeenCalledWith({ where: { id: { in: [GROUP] } } });
        expect(realtime.closeGroup).toHaveBeenCalledWith(GROUP, 'left');
    });

    it('a trip group stays when its last member leaves, and nobody becomes owner', async () => {
        const { service, prisma, tx } = setup();
        prisma.groupMember.findUnique.mockResolvedValueOnce(member('m-1', 'guide', 'GUIDE'));
        prisma.travelGroup.findUnique.mockResolvedValue({ trip_uuid: TRIP });
        prisma.groupMember.findMany.mockResolvedValueOnce([]);
        await service.leave('guide', GROUP);
        expect(prisma.travelGroup.deleteMany).not.toHaveBeenCalled();
        expect(tx.groupMember.delete).toHaveBeenCalledWith({ where: { id: 'm-1' } });
        expect(tx.groupMember.update).not.toHaveBeenCalled();
    });

    it('turning sharing off deletes the stored position when no other group gets it', async () => {
        const { service, prisma } = setup();
        prisma.groupMember.findUnique.mockResolvedValue({ ...member('m-1', 'u1', 'MEMBER', true), group: { trip_uuid: null } });
        prisma.travelGroup.findUnique.mockResolvedValue(accessRow(member('m-1', 'u1', 'MEMBER', true)));
        prisma.groupMember.findMany.mockResolvedValueOnce([]); // still-sharing lookup
        await service.setSharing('u1', GROUP, false);
        expect(prisma.userLocation.deleteMany).toHaveBeenCalledWith({ where: { user_uuid: { in: ['u1'] } } });
    });

    it('turning sharing off keeps the position while another group still gets it', async () => {
        const { service, prisma } = setup();
        prisma.groupMember.findUnique.mockResolvedValue({ ...member('m-1', 'u1', 'MEMBER', true), group: { trip_uuid: null } });
        prisma.travelGroup.findUnique.mockResolvedValue(accessRow(member('m-1', 'u1', 'MEMBER', true)));
        prisma.groupMember.findMany.mockResolvedValueOnce([{ user_uuid: 'u1' }]);
        await service.setSharing('u1', GROUP, false);
        expect(prisma.userLocation.deleteMany).not.toHaveBeenCalled();
    });

    it('only exposes a location for members who share it', () => {
        const { service } = setup();
        const loc = { lat: 1, lng: 2, accuracy: null, heading: null, updated_at: new Date() };
        const base = { user: { display_name: null, email: 'ana@example.com', phone: null, location: loc } };
        expect(service.toMemberView({ ...member('a', 'a', 'MEMBER', false), ...base } as never).location).toBeNull();
        const shared = service.toMemberView({ ...member('b', 'b', 'MEMBER', true), ...base } as never);
        expect(shared.location).toMatchObject({ lat: 1, lng: 2 });
        expect(shared.name).toBe('ana');
        expect(shared.phone).toBeUndefined();
    });

    describe('agency trip groups', () => {
        const tripGroup = (members: ReturnType<typeof member>[], arrivals: { user_uuid: string; source: string; arrived_at: Date }[] = []) => ({
            id: GROUP,
            name: 'Bus 1',
            created_at: new Date(),
            join_token: 'tok-abcdefghijklmnopqrstuvwxyz',
            members,
            invites: [
                {
                    id: 'i1',
                    phone: '+306911111111',
                    email: 'x@example.com',
                    name: 'Xenia',
                    inviter_uuid: 'owner',
                    invitee: null,
                    inviter: null,
                    status: 'PENDING',
                    expires_at: new Date(),
                    created_at: new Date(),
                },
            ],
            arrivals,
            meeting_point: null,
            trip: { id: TRIP, name: 'Crete', starts_on: new Date(), ends_on: new Date(), organization: { id: ORG, name: 'Aegean Tours' } },
        });
        const roster = () => [member('m-g', 'guide', 'GUIDE'), member('m-a', 'ana', 'MEMBER', true), member('m-b', 'ben', 'MEMBER')];

        it('a traveller sees the guides and themselves, no invites, no contacts and no headcount', async () => {
            const { service, prisma } = setup();
            prisma.travelGroup.findUnique.mockResolvedValue(accessRow(member('m-a', 'ana', 'MEMBER'), true));
            prisma.travelGroup.findUniqueOrThrow.mockResolvedValue(tripGroup(roster()));
            const g = await service.get('ana', GROUP);
            expect(g.members.map((m) => m.user_id)).toEqual(['guide', 'ana']);
            expect(g.member_count).toBe(3);
            expect(g.invites).toEqual([]);
            expect(g.members[0].phone).toBeUndefined();
            expect(g).toMatchObject({ access: 'MEMBER', can_manage: false, can_edit: false, headcount: null, join_url: null, trip: { name: 'Crete' } });
        });

        it("the agency's staff see everyone with contacts, the headcount and the join link, without being in the group", async () => {
            const { service, prisma } = setup();
            prisma.travelGroup.findUnique.mockResolvedValue(accessRow(null, true));
            prisma.organizationMember.findUnique.mockResolvedValue({ role: 'GUIDE' });
            prisma.travelGroup.findUniqueOrThrow.mockResolvedValue(tripGroup(roster(), [{ user_uuid: 'ana', source: 'AUTO', arrived_at: new Date() }]));
            const g = await service.get('office', GROUP);
            expect(g.members).toHaveLength(3);
            expect(g.members[1]).toMatchObject({ user_id: 'ana', email: 'ana@example.com', arrival: { source: 'AUTO' } });
            expect(g.members[2].arrival).toBeNull();
            expect(g.invites[0]).toMatchObject({ phone: '+306911111111', email: 'x@example.com', name: 'Xenia' });
            expect(g).toMatchObject({ access: 'STAFF', can_manage: true, can_edit: false, headcount: { here: 1, total: 2 }, join_url: 'https://app.example.com/join/tok-abcdefghijklmnopqrstuvwxyz' });
        });

        it('only staff manage a trip group, and only agency owners rename or delete it', async () => {
            const { service, prisma } = setup();
            prisma.travelGroup.findUnique.mockResolvedValue(accessRow(member('m-a', 'ana', 'MEMBER'), true));
            await expect(service.assertManager(GROUP, 'ana')).rejects.toBeInstanceOf(ForbiddenException);
            prisma.travelGroup.findUnique.mockResolvedValue(accessRow(member('m-g', 'guide', 'GUIDE'), true));
            prisma.organizationMember.findUnique.mockResolvedValue({ role: 'GUIDE' });
            await expect(service.assertManager(GROUP, 'guide')).resolves.toMatchObject({ staffRole: 'GUIDE' });
            await expect(service.assertEditor(GROUP, 'guide')).rejects.toBeInstanceOf(ForbiddenException);
            prisma.organizationMember.findUnique.mockResolvedValue({ role: 'OWNER' });
            await expect(service.assertEditor(GROUP, 'owner')).resolves.toMatchObject({ staffRole: 'OWNER' });
        });

        it('agency staff who are also a traveller in the group see it as a traveller: guides and themselves only', async () => {
            const { service, prisma } = setup();
            // Same person: a guide of the agency (staff) and a traveller (MEMBER) in this very group.
            prisma.travelGroup.findUnique.mockResolvedValue(accessRow(member('m-a', 'ana', 'MEMBER'), true));
            prisma.organizationMember.findUnique.mockResolvedValue({ role: 'GUIDE' });
            prisma.travelGroup.findUniqueOrThrow.mockResolvedValue(tripGroup(roster(), [{ user_uuid: 'ben', source: 'AUTO', arrived_at: new Date() }]));
            const g = await service.get('ana', GROUP);
            expect(g.members.map((m) => m.user_id)).toEqual(['guide', 'ana']);
            expect(g.members.every((m) => m.phone === undefined && m.email === undefined)).toBe(true);
            expect(g).toMatchObject({ access: 'MEMBER', can_manage: false, can_edit: false, headcount: null, join_url: null, invites: [] });
        });

        it('a traveller of a trip group cannot leave it, on their own or by removing themselves', async () => {
            const { service, prisma } = setup();
            prisma.groupMember.findUnique.mockResolvedValue(member('m-a', 'ana', 'MEMBER'));
            prisma.travelGroup.findUnique.mockResolvedValue({ trip_uuid: TRIP });
            await expect(service.leave('ana', GROUP)).rejects.toBeInstanceOf(ForbiddenException);
            await expect(service.removeMember('ana', GROUP, 'ana')).rejects.toBeInstanceOf(ForbiddenException);
            expect(prisma.groupMember.findMany).not.toHaveBeenCalled();
        });

        it('a guide of a trip group can still leave it', async () => {
            const { service, prisma, tx } = setup();
            prisma.groupMember.findUnique.mockResolvedValue({ ...member('m-g', 'guide', 'GUIDE'), group: { trip_uuid: TRIP } });
            prisma.travelGroup.findUnique.mockResolvedValue({ trip_uuid: TRIP });
            await expect(service.leave('guide', GROUP)).resolves.toEqual({ left: true });
            expect(tx.groupMember.delete).toHaveBeenCalled();
        });

        it("a traveller's events go to staff and the traveller only; a guide's to everyone", async () => {
            const { service, prisma } = setup();
            prisma.groupMember.findUnique.mockResolvedValue({ role: 'MEMBER', group: { trip_uuid: TRIP } });
            const filter = (await service.visibilityOf(GROUP, 'ana'))!;
            expect(filter({ userId: 'ben', staff: false } as never)).toBe(false);
            expect(filter({ userId: 'ana', staff: false } as never)).toBe(true);
            expect(filter({ userId: 'office', staff: true } as never)).toBe(true);
            prisma.groupMember.findUnique.mockResolvedValue({ role: 'GUIDE', group: { trip_uuid: TRIP } });
            expect(await service.visibilityOf(GROUP, 'guide')).toBeUndefined();
        });
    });
});
