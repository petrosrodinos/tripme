import { BadRequestException, GoneException } from '@nestjs/common';
import { InvitesService } from './invites.service';

// The real service pulls in web-push (ESM-only deps); tests pass a mock instance anyway.
jest.mock('@/modules/notifications/notifications.service', () => ({ NotificationsService: class {} }));

const GROUP = 'g1';
const ME = 'u-me';
const FRIEND = 'u-friend';
const future = () => new Date(Date.now() + 86_400_000);

function setup() {
    const tx = {
        groupInvite: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
        groupMember: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
        groupMember: { count: jest.fn().mockResolvedValue(1), findUnique: jest.fn().mockResolvedValue(null) },
        user: { findUnique: jest.fn().mockResolvedValue(null) },
        groupInvite: {
            findFirst: jest.fn().mockResolvedValue(null),
            findUnique: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'inv-new', ...data })),
            update: jest.fn().mockImplementation(({ where, data }) => Promise.resolve({ id: where.id, token: 'existing-token-123456789', phone: '+306900000000', ...data })),
            updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        },
        travelGroup: { findUnique: jest.fn().mockResolvedValue({ name: 'Lisbon' }) },
        pushSubscription: { findMany: jest.fn().mockResolvedValue([{ id: 's1', endpoint: 'e', p256dh: 'p', auth: 'a' }]) },
        $transaction: jest.fn().mockImplementation((fn: (t: typeof tx) => unknown) => fn(tx)),
    };
    const groups = { assertMember: jest.fn().mockResolvedValue({ role: 'MEMBER' }), assertCanJoinAnother: jest.fn().mockResolvedValue(undefined), broadcastMember: jest.fn() };
    const notifications = { sendTo: jest.fn().mockResolvedValue('sent') };
    const rateLimit = { consume: jest.fn() };
    const config = { get: jest.fn().mockReturnValue('https://app.example.com/') };
    const service = new InvitesService(prisma as never, groups as never, notifications as never, rateLimit as never, config as never, { broadcast: jest.fn(), notifyUsers: jest.fn() } as never);
    return { service, prisma, tx, groups, notifications };
}

const flush = () => new Promise((r) => setImmediate(r));

describe('InvitesService.create', () => {
    it('delivers in the app (and by push) when the phone belongs to a user', async () => {
        const { service, prisma, notifications } = setup();
        // By phone → the invitee; by id → the inviter's name for the push text.
        prisma.user.findUnique.mockImplementation(({ where }) => Promise.resolve(where.phone ? { id: FRIEND } : { display_name: 'Maria', email: 'maria@example.com' }));
        const res = await service.create(ME, GROUP, { phone: '+306911111111' });
        expect(res.delivered).toBe('in_app');
        expect(prisma.groupInvite.create.mock.calls[0][0].data).toMatchObject({ invitee_uuid: FRIEND, phone: '+306911111111', inviter_uuid: ME });
        expect(res.share_url).toMatch(/^https:\/\/app\.example\.com\/join\/[A-Za-z0-9_-]{20,}$/);
        await flush();
        expect(notifications.sendTo).toHaveBeenCalledWith(
            expect.objectContaining({ id: 's1' }),
            expect.objectContaining({ url: '/groups?invite=inv-new', body: expect.stringContaining('Maria invited you') }),
        );
    });

    it('returns a link only when nobody has the phone yet', async () => {
        const { service, prisma, notifications } = setup();
        const res = await service.create(ME, GROUP, { phone: '+306922222222' });
        expect(res.delivered).toBe('link_only');
        expect(prisma.groupInvite.create.mock.calls[0][0].data.invitee_uuid).toBeNull();
        await flush();
        expect(notifications.sendTo).not.toHaveBeenCalled();
    });

    it('reuses a pending invite to the same phone instead of creating another (no repeat push)', async () => {
        const { service, prisma, notifications } = setup();
        prisma.user.findUnique.mockResolvedValue({ id: FRIEND });
        prisma.groupInvite.findFirst.mockResolvedValue({ id: 'inv-old' });
        const res = await service.create(ME, GROUP, { phone: '+306900000000' });
        expect(prisma.groupInvite.create).not.toHaveBeenCalled();
        expect(prisma.groupInvite.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'inv-old' } }));
        expect(res.share_url).toContain('/join/existing-token-123456789');
        await flush();
        expect(notifications.sendTo).not.toHaveBeenCalled();
    });

    it('refuses your own number', async () => {
        const { service, prisma } = setup();
        prisma.user.findUnique.mockResolvedValue({ id: ME });
        await expect(service.create(ME, GROUP, { phone: '+306933333333' })).rejects.toBeInstanceOf(BadRequestException);
    });
});

describe('InvitesService.acceptByToken', () => {
    const TOKEN = 'abcdefghijklmnopqrstuvwxyz012345';

    it('rejects an expired link', async () => {
        const { service, prisma } = setup();
        prisma.groupInvite.findUnique.mockResolvedValue({ id: 'i1', group_uuid: GROUP, status: 'PENDING', expires_at: new Date(Date.now() - 1000) });
        await expect(service.acceptByToken(ME, TOKEN, {})).rejects.toBeInstanceOf(GoneException);
    });

    it('rejects a link someone else used a moment earlier (single use)', async () => {
        const { service, prisma, tx } = setup();
        prisma.groupInvite.findUnique.mockResolvedValue({ id: 'i1', group_uuid: GROUP, status: 'PENDING', expires_at: future() });
        tx.groupInvite.updateMany.mockResolvedValue({ count: 0 });
        await expect(service.acceptByToken(ME, TOKEN, {})).rejects.toBeInstanceOf(GoneException);
        expect(tx.groupMember.create).not.toHaveBeenCalled();
    });

    it('joins with the sharing choice and announces the new member', async () => {
        const { service, prisma, tx, groups } = setup();
        prisma.groupInvite.findUnique.mockResolvedValue({ id: 'i1', group_uuid: GROUP, status: 'PENDING', expires_at: future() });
        const res = await service.acceptByToken(ME, TOKEN, { sharing_enabled: true });
        expect(res).toEqual({ group_id: GROUP, already_member: false });
        expect(tx.groupMember.create).toHaveBeenCalledWith({ data: expect.objectContaining({ group_uuid: GROUP, user_uuid: ME, sharing_enabled: true }) });
        expect(groups.broadcastMember).toHaveBeenCalledWith(GROUP, ME);
    });
});

describe('InvitesService.linkPendingInvites', () => {
    it('attaches pending invites for the phone to the user who just added it', async () => {
        const { service, prisma } = setup();
        prisma.groupInvite.updateMany.mockResolvedValue({ count: 2 });
        await service.linkPendingInvites({ userId: FRIEND, phone: '+306944444444' });
        const call = prisma.groupInvite.updateMany.mock.calls[0][0];
        expect(call.where).toMatchObject({ phone: '+306944444444', status: 'PENDING' });
        expect(call.data).toEqual({ invitee_uuid: FRIEND });
    });
});
