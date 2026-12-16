import { TravellerProfilesService } from './traveller-profiles.service';

type Card = Record<string, unknown> & { id: string; user_uuid: string | null };
const card = (c: Partial<Card> & { id: string }): Card => ({
    user_uuid: null,
    full_name: null,
    date_of_birth: null,
    allergies: null,
    medical_notes: null,
    nationality: null,
    updated_at: new Date(),
    ...c,
});

function setup(opts: { customer?: { profile_uuid: string | null }; cards?: Card[] }) {
    const cards = opts.cards ?? [];
    const prisma = {
        agencyCustomer: { findUnique: jest.fn().mockResolvedValue(opts.customer ?? null), update: jest.fn().mockResolvedValue({}), updateMany: jest.fn().mockResolvedValue({}) },
        emergencyCard: {
            findUnique: jest.fn(({ where }: { where: { id?: string; user_uuid?: string } }) =>
                Promise.resolve(cards.find((c) => (where.id ? c.id === where.id : c.user_uuid === where.user_uuid)) ?? null),
            ),
            create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'new', ...data })),
            update: jest.fn().mockResolvedValue({}),
            upsert: jest.fn().mockImplementation(({ create }) => Promise.resolve(card({ id: 'x', ...create }))),
            delete: jest.fn().mockResolvedValue({}),
        },
        $transaction: jest.fn(async (fn: (tx: unknown) => Promise<void>) => fn(prisma)),
    };
    return { service: new TravellerProfilesService(prisma as never), prisma };
}

describe('TravellerProfilesService', () => {
    it("saves the traveller's own card against their account (one row per account)", async () => {
        const { service, prisma } = setup({});
        await service.saveMine('u1', { allergies: 'peanuts', date_of_birth: '1990-01-02' });
        const call = prisma.emergencyCard.upsert.mock.calls[0][0];
        expect(call.where).toEqual({ user_uuid: 'u1' });
        expect(call.update).toEqual({ allergies: 'peanuts', date_of_birth: new Date('1990-01-02T00:00:00.000Z') });
    });

    describe('saveForCustomer', () => {
        it('does nothing when no field is set', async () => {
            const { service, prisma } = setup({});
            await service.saveForCustomer({ id: 'c1', user_uuid: null, profile_uuid: null }, {});
            expect(prisma.emergencyCard.create).not.toHaveBeenCalled();
            expect(prisma.emergencyCard.update).not.toHaveBeenCalled();
        });

        it('creates a profile of its own for a customer without an account', async () => {
            const { service, prisma } = setup({});
            await service.saveForCustomer({ id: 'c1', user_uuid: null, profile_uuid: null }, { allergies: 'nuts' });
            expect(prisma.emergencyCard.create).toHaveBeenCalledWith({ data: { user_uuid: null, allergies: 'nuts' } });
            expect(prisma.agencyCustomer.update).toHaveBeenCalledWith({ where: { id: 'c1' }, data: { profile_uuid: 'new' } });
        });

        it("edits the account's own card for a customer with an account, instead of keeping a copy", async () => {
            const { service, prisma } = setup({ cards: [card({ id: 'k1', user_uuid: 'u1', allergies: 'old' })] });
            await service.saveForCustomer({ id: 'c1', user_uuid: 'u1', profile_uuid: null }, { allergies: 'new' });
            expect(prisma.emergencyCard.create).not.toHaveBeenCalled();
            expect(prisma.emergencyCard.update).toHaveBeenCalledWith({ where: { id: 'k1' }, data: { allergies: 'new' } });
            expect(prisma.agencyCustomer.update).toHaveBeenCalledWith({ where: { id: 'c1' }, data: { profile_uuid: 'k1' } });
        });

        it('clears a field when it is set to null', async () => {
            const { service, prisma } = setup({ cards: [card({ id: 'p1', allergies: 'x' })] });
            await service.saveForCustomer({ id: 'c1', user_uuid: null, profile_uuid: 'p1' }, { allergies: null });
            expect(prisma.emergencyCard.update).toHaveBeenCalledWith({ where: { id: 'p1' }, data: { allergies: null } });
        });
    });

    describe('link (the customer gets an account)', () => {
        it("lets the account adopt the customer's profile when it has no card yet", async () => {
            const { service, prisma } = setup({ customer: { profile_uuid: 'p1' }, cards: [card({ id: 'p1', allergies: 'nuts' })] });
            await service.link('c1', 'u1');
            expect(prisma.emergencyCard.update).toHaveBeenCalledWith({ where: { id: 'p1' }, data: { user_uuid: 'u1' } });
            expect(prisma.emergencyCard.delete).not.toHaveBeenCalled();
        });

        it("merges into the account's card without overwriting what the traveller wrote, then drops the leftover", async () => {
            const { service, prisma } = setup({
                customer: { profile_uuid: 'p1' },
                cards: [card({ id: 'p1', allergies: 'agency says nuts', nationality: 'GR' }), card({ id: 'k1', user_uuid: 'u1', allergies: 'traveller says shellfish' })],
            });
            await service.link('c1', 'u1');
            expect(prisma.emergencyCard.update).toHaveBeenCalledWith({ where: { id: 'k1' }, data: { nationality: 'GR' } });
            expect(prisma.agencyCustomer.updateMany).toHaveBeenCalledWith({ where: { profile_uuid: 'p1' }, data: { profile_uuid: 'k1' } });
            expect(prisma.emergencyCard.delete).toHaveBeenCalledWith({ where: { id: 'p1' } });
        });

        it('only points at the account card when the customer had no profile', async () => {
            const { service, prisma } = setup({ customer: { profile_uuid: null }, cards: [card({ id: 'k1', user_uuid: 'u1' })] });
            await service.link('c1', 'u1');
            expect(prisma.agencyCustomer.update).toHaveBeenCalledWith({ where: { id: 'c1' }, data: { profile_uuid: 'k1' } });
        });

        it('is a no-op when it is already the same record', async () => {
            const { service, prisma } = setup({ customer: { profile_uuid: 'k1' }, cards: [card({ id: 'k1', user_uuid: 'u1' })] });
            await service.link('c1', 'u1');
            expect(prisma.emergencyCard.update).not.toHaveBeenCalled();
            expect(prisma.agencyCustomer.update).not.toHaveBeenCalled();
        });
    });
});
