import { ForbiddenException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { AgenciesService } from './agencies.service';

const ORG = 'o1';

function setup() {
    const prisma = {
        organization: {
            create: jest.fn().mockResolvedValue({ id: ORG }),
            findUniqueOrThrow: jest.fn().mockResolvedValue({ id: ORG, name: 'Aegean Tours', created_at: new Date(), _count: { trips: 0 }, members: [], invites: [] }),
            findUnique: jest.fn().mockResolvedValue({ name: 'Aegean Tours' }),
            delete: jest.fn(),
        },
        organizationInvite: {
            upsert: jest.fn().mockImplementation(({ create }) => Promise.resolve({ id: 'inv1', ...create, created_at: new Date() })),
            findUnique: jest.fn(),
            count: jest.fn().mockResolvedValue(0),
            delete: jest.fn().mockReturnValue('delete-op'),
            deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
        },
        organizationMember: {
            findUnique: jest.fn(),
            findMany: jest.fn().mockResolvedValue([]),
            findFirst: jest.fn(),
            count: jest.fn().mockResolvedValue(0),
            create: jest.fn().mockReturnValue('create-op'),
            update: jest.fn(),
            upsert: jest.fn().mockReturnValue('upsert-op'),
            delete: jest.fn(),
        },
        user: { findFirst: jest.fn().mockResolvedValue(null), findUnique: jest.fn().mockResolvedValue({ display_name: 'Petros', email: 'p@example.com' }) },
        $transaction: jest.fn().mockResolvedValue([]),
        groupMember: { findMany: jest.fn().mockResolvedValue([]) },
        travelGroup: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const groups = { dropFromGroups: jest.fn(), deleteGroups: jest.fn() };
    const env: Record<string, string> = { APP_URL: 'https://app.example.com', RESEND_API_KEY: 'key' };
    const config = { get: (k: string) => env[k] };
    const mail = { sendEmail: jest.fn().mockResolvedValue({}) };
    const domains = { disconnect: jest.fn() };
    return { service: new AgenciesService(prisma as never, groups as never, config as never, mail as never, domains as never), prisma, groups, mail, domains };
}

const staff = (user: string, role: 'OWNER' | 'GUIDE') => ({ id: `m-${user}`, org_uuid: ORG, user_uuid: user, role, created_at: new Date() });

describe('AgenciesService', () => {
    it('makes whoever starts an agency its owner', async () => {
        const { service, prisma } = setup();
        prisma.organizationMember.findUnique.mockResolvedValue(staff('me', 'OWNER'));
        await service.create('me', { name: 'Aegean Tours' });
        expect(prisma.organization.create).toHaveBeenCalledWith({ data: { name: 'Aegean Tours', members: { create: { user_uuid: 'me', role: 'OWNER' } } } });
    });

    it('hides agencies from outsiders (404) and keeps changes to owners (403)', async () => {
        const { service, prisma } = setup();
        prisma.organizationMember.findUnique.mockResolvedValue(null);
        await expect(service.get('stranger', ORG)).rejects.toBeInstanceOf(NotFoundException);
        prisma.organizationMember.findUnique.mockResolvedValue(staff('guide', 'GUIDE'));
        await expect(service.update('guide', ORG, { name: 'X' })).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('adds an existing account straight away', async () => {
        const { service, prisma } = setup();
        prisma.organizationMember.findUnique.mockResolvedValueOnce(staff('me', 'OWNER')).mockResolvedValueOnce(null).mockResolvedValue(staff('me', 'OWNER'));
        prisma.user.findFirst.mockResolvedValue({ id: 'guide' });
        const result = await service.addStaff('me', ORG, { email: 'guide@example.com' });
        expect(prisma.organizationMember.create).toHaveBeenCalledWith({ data: { org_uuid: ORG, user_uuid: 'guide', role: 'GUIDE' } });
        expect(result.invite).toBeNull();
    });

    it('invites an email without an account to sign up, with a link that adds them', async () => {
        const { service, prisma } = setup();
        prisma.organizationMember.findUnique.mockResolvedValue(staff('me', 'OWNER'));
        const result = await service.addStaff('me', ORG, { email: 'new@example.com', role: 'OWNER' });
        expect(prisma.organizationMember.create).not.toHaveBeenCalled();
        const created = prisma.organizationInvite.upsert.mock.calls[0][0].create;
        expect(created).toMatchObject({ org_uuid: ORG, email: 'new@example.com', role: 'OWNER', inviter_uuid: 'me' });
        expect(result.invite).toEqual({ email: 'new@example.com', invite_url: `https://app.example.com/agency-invite/${created.token}`, email_sent: true });
    });

    it('counts open invites towards the staff limit', async () => {
        const { service, prisma } = setup();
        prisma.organizationMember.findUnique.mockResolvedValue(staff('me', 'OWNER'));
        prisma.organizationMember.count.mockResolvedValue(30);
        prisma.organizationInvite.count.mockResolvedValue(20);
        await expect(service.addStaff('me', ORG, { email: 'new@example.com' })).rejects.toMatchObject({ response: { code: 'AGENCY_STAFF_LIMIT_REACHED' } });
    });

    it('joins the agency on sign-up only with a valid invite for that same email', async () => {
        const { service, prisma } = setup();
        const invite = { id: 'inv1', org_uuid: ORG, email: 'new@example.com', role: 'GUIDE', token: 't', expires_at: new Date(Date.now() + 60_000) };
        prisma.organizationInvite.findUnique.mockResolvedValue(invite);

        await service.onUserRegistered({ userId: 'u1', email: 'someone.else@example.com', agencyInvite: 't' });
        await service.onUserRegistered({ userId: 'u1', email: 'new@example.com' });
        prisma.organizationInvite.findUnique.mockResolvedValueOnce({ ...invite, expires_at: new Date(Date.now() - 1) });
        await service.onUserRegistered({ userId: 'u1', email: 'new@example.com', agencyInvite: 't' });
        expect(prisma.$transaction).not.toHaveBeenCalled();

        await service.onUserRegistered({ userId: 'u1', email: 'New@Example.com', agencyInvite: 't' });
        expect(prisma.organizationMember.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: { org_uuid: ORG, user_uuid: 'u1', role: 'GUIDE' } }));
        expect(prisma.$transaction).toHaveBeenCalledWith(['upsert-op', 'delete-op']);
    });

    it('lets a signed-in account with the invited email accept, and no one else', async () => {
        const { service, prisma } = setup();
        const invite = { id: 'inv1', org_uuid: ORG, email: 'new@example.com', role: 'OWNER', token: 't', expires_at: new Date(Date.now() + 60_000) };
        prisma.organizationInvite.findUnique.mockResolvedValue(invite);
        (prisma.user as Record<string, jest.Mock>).findUniqueOrThrow = jest.fn().mockResolvedValue({ email: 'other@example.com' });
        await expect(service.acceptInvite('u1', 't')).rejects.toMatchObject({ response: { code: 'AGENCY_INVITE_EMAIL_MISMATCH' } });

        (prisma.user as Record<string, jest.Mock>).findUniqueOrThrow.mockResolvedValue({ email: 'NEW@example.com' });
        prisma.organizationMember.findUnique.mockResolvedValue(null);
        await expect(service.acceptInvite('u1', 't')).resolves.toEqual({ agency_id: ORG, already_member: false });
        expect(prisma.organizationMember.create).toHaveBeenCalledWith({ data: { org_uuid: ORG, user_uuid: 'u1', role: 'OWNER' } });

        prisma.organizationMember.findUnique.mockResolvedValue(staff('u1', 'GUIDE'));
        await expect(service.acceptInvite('u1', 't')).resolves.toEqual({ agency_id: ORG, already_member: true });

        prisma.organizationInvite.findUnique.mockResolvedValue({ ...invite, expires_at: new Date(Date.now() - 1) });
        await expect(service.acceptInvite('u1', 't')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('previews a live invite and 404s an expired one', async () => {
        const { service, prisma } = setup();
        prisma.organizationInvite.findUnique.mockResolvedValueOnce({
            email: 'new@example.com',
            role: 'GUIDE',
            expires_at: new Date(Date.now() + 60_000),
            organization: { name: 'Aegean Tours' },
            inviter: { display_name: 'Petros', email: 'p@example.com' },
        });
        await expect(service.previewInvite('t')).resolves.toEqual({ email: 'new@example.com', role: 'GUIDE', organization_name: 'Aegean Tours', invited_by: 'Petros' });
        prisma.organizationInvite.findUnique.mockResolvedValueOnce({ expires_at: new Date(Date.now() - 1) });
        await expect(service.previewInvite('t')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('never leaves an agency without an owner', async () => {
        const { service, prisma } = setup();
        prisma.organizationMember.findUnique.mockResolvedValue(staff('me', 'OWNER'));
        prisma.organizationMember.count.mockResolvedValue(1);
        await expect(service.removeStaff('me', ORG, 'me')).rejects.toBeInstanceOf(UnprocessableEntityException);
        await expect(service.updateStaff('me', ORG, 'me', { role: 'GUIDE' })).rejects.toBeInstanceOf(UnprocessableEntityException);
        expect(prisma.organizationMember.delete).not.toHaveBeenCalled();
    });

    it('a guide who leaves also leaves the groups they led for the agency', async () => {
        const { service, prisma, groups } = setup();
        prisma.organizationMember.findUnique.mockResolvedValue(staff('guide', 'GUIDE'));
        prisma.groupMember.findMany.mockResolvedValue([{ group_uuid: 'g1' }, { group_uuid: 'g2' }]);
        await expect(service.removeStaff('guide', ORG, 'guide')).resolves.toEqual({ left: true });
        expect(prisma.organizationMember.delete).toHaveBeenCalledWith({ where: { id: 'm-guide' } });
        expect(groups.dropFromGroups).toHaveBeenCalledWith('guide', ['g1', 'g2'], 'removed');
    });

    it("deleting the only owner's account hands the agency to the longest-serving staff member", async () => {
        const { service, prisma } = setup();
        prisma.organizationMember.findMany.mockResolvedValue([staff('me', 'OWNER')]);
        prisma.organizationMember.count.mockResolvedValue(0);
        prisma.organizationMember.findFirst.mockResolvedValue(staff('guide', 'GUIDE'));
        await service.onUserDeleting({ userId: 'me' });
        expect(prisma.organizationMember.update).toHaveBeenCalledWith({ where: { id: 'm-guide' }, data: { role: 'OWNER' } });
        expect(prisma.organization.delete).not.toHaveBeenCalled();
    });

    it('deleting an agency takes its custom domain off the web host', async () => {
        const { service, prisma, domains } = setup();
        prisma.organizationMember.findMany.mockResolvedValue([staff('me', 'OWNER')]);
        prisma.organizationMember.count.mockResolvedValue(0);
        prisma.organizationMember.findFirst.mockResolvedValue(null);
        prisma.organization.findUniqueOrThrow.mockResolvedValue({ custom_domain: 'trips.acme.com' });
        await service.onUserDeleting({ userId: 'me' });
        expect(prisma.organization.delete).toHaveBeenCalledWith({ where: { id: ORG } });
        expect(domains.disconnect).toHaveBeenCalledWith('trips.acme.com');
    });
});
