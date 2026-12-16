jest.mock('web-push', () => ({ __esModule: true, default: {}, WebPushError: class extends Error {} }));

import { ConflictException } from '@nestjs/common';
import { AgencyContextService } from '@/modules/agency-context/agency-context.service';
import { AnnouncementsService } from './announcements.service';
import { CustomersService } from './customers.service';
import { describeChange } from './itinerary.service';
import { TripAlertsService } from './trip-alerts.service';

const day = (s: string) => new Date(`${s}T00:00:00Z`);
const item = (over: Record<string, unknown> = {}) =>
    ({
        id: 'i1',
        trip_uuid: 't1',
        group_uuid: null,
        day: day('2026-12-13'),
        start_time: '13:00',
        end_time: null,
        kind: 'MEAL',
        title: 'Lunch',
        notes: null,
        place_name: 'Taverna',
        lat: 35.3,
        lng: 25.1,
        address: null,
        local_address: null,
        place_id: null,
        outdoor: false,
        position: 0,
        updated_at: new Date('2026-12-01T10:00:00Z'),
        ...over,
    }) as never;

describe('itinerary change wording', () => {
    it('says what travellers care about', () => {
        expect(describeChange(item(), item({ start_time: '13:30' }))).toBe('Lunch moved to 13:30');
        expect(describeChange(item(), item({ place_name: 'Peskesi', lat: 35.33 }))).toBe('Lunch now at Peskesi');
        expect(describeChange(item(), item({ day: day('2026-12-14') }))).toBe('Lunch moved to Monday 13:00');
        expect(describeChange(item(), item({ notes: 'Bring water' }))).toBe('Lunch: details updated');
        expect(describeChange(item(), item())).toBeNull();
    });
});

function alertsSetup(now: Date) {
    const trip = { id: 't1', org_uuid: 'o1', name: 'Crete', starts_on: new Date(now.getTime() - 86_400_000), ends_on: new Date(now.getTime() + 3 * 86_400_000), drift_alert_m: 500 };
    const prisma = {
        travelGroup: { findUnique: jest.fn().mockResolvedValue({ id: 'g1', name: 'Bus 1', trip }) },
        groupMember: { findMany: jest.fn() },
        tripAlert: { findFirst: jest.fn().mockResolvedValue(null), findUnique: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({ id: 'a1' }), update: jest.fn() },
        user: {
            findUniqueOrThrow: jest.fn().mockResolvedValue({ display_name: 'Ana', email: 'ana@example.com' }),
            findUnique: jest.fn().mockResolvedValue({ display_name: 'Guide', email: 'g@example.com' }),
        },
        groupMeetingPoint: { findMany: jest.fn() },
        itineraryItem: { findMany: jest.fn(), findFirst: jest.fn() },
        trip: { findUniqueOrThrow: jest.fn().mockResolvedValue(trip) },
    };
    const access = { responderIds: jest.fn().mockResolvedValue(['guide']) };
    const notify = { push: jest.fn().mockResolvedValue(new Set()) };
    const itinerary = { swap: jest.fn() };
    const weather = { forecast: jest.fn(), hourAt: jest.fn() };
    const agencies = { assertStaff: jest.fn().mockResolvedValue({}) };
    const service = new TripAlertsService(prisma as never, agencies as never, access as never, notify as never, itinerary as never, weather as never);
    return { service, prisma, notify, itinerary, weather, trip };
}

describe('TripAlertsService', () => {
    const now = new Date();
    const at = (lat: number, lng: number) => ({ role: 'MEMBER', user: { location: { lat, lng } } });

    it('alerts responders when a traveller drifts beyond the trip distance, once', async () => {
        const { service, prisma, notify } = alertsSetup(now);
        prisma.groupMember.findMany.mockResolvedValue([at(35.0, 25.0), at(35.0001, 25.0001)]);
        await service.checkDrift('ana', { lat: 35.02, lng: 25.0 }, 'g1', now); // ~2.2 km away
        expect(prisma.tripAlert.create).toHaveBeenCalledWith(
            expect.objectContaining({ data: expect.objectContaining({ kind: 'DRIFT', user_uuid: 'ana', message: expect.stringContaining('2.2 km') }) }),
        );
        expect(notify.push).toHaveBeenCalledWith(['guide'], expect.objectContaining({ title: expect.stringContaining('away from the group') }));

        prisma.tripAlert.create.mockClear();
        prisma.tripAlert.findFirst.mockResolvedValueOnce({ id: 'open', data: {} });
        await service.checkDrift('ana', { lat: 35.02, lng: 25.0 }, 'g1', now);
        expect(prisma.tripAlert.create).not.toHaveBeenCalled();
    });

    it('clears the drift alert when the traveller is back, and ignores it when no one else shares', async () => {
        const { service, prisma } = alertsSetup(now);
        prisma.groupMember.findMany.mockResolvedValue([at(35.0, 25.0)]);
        prisma.tripAlert.findFirst.mockResolvedValueOnce({ id: 'open', data: {} });
        await service.checkDrift('ana', { lat: 35.001, lng: 25.0 }, 'g1', now);
        expect(prisma.tripAlert.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'open' }, data: expect.objectContaining({ resolved_at: now }) }));

        prisma.groupMember.findMany.mockResolvedValue([]);
        prisma.tripAlert.findFirst.mockClear();
        await service.checkDrift('ana', { lat: 36, lng: 25 }, 'g1', now);
        expect(prisma.tripAlert.findFirst).not.toHaveBeenCalled();
    });

    it("uses the guide's position as the group's when the guide shares", async () => {
        const { service, prisma } = alertsSetup(now);
        // Two travellers wandered off together; the guide is where the group is.
        prisma.groupMember.findMany.mockResolvedValue([{ role: 'GUIDE', user: { location: { lat: 35.0, lng: 25.0 } } }, at(35.03, 25.0), at(35.03, 25.0)]);
        await service.checkDrift('ana', { lat: 35.03, lng: 25.0 }, 'g1', now);
        expect(prisma.tripAlert.create).toHaveBeenCalled();
    });

    it('lists who missed the meeting point, once per meeting', async () => {
        const { service, prisma, notify, trip } = alertsSetup(now);
        const meetAt = new Date(now.getTime() - 10 * 60_000);
        prisma.groupMeetingPoint.findMany.mockResolvedValue([
            {
                name: 'Harbour',
                meet_at: meetAt,
                group: {
                    id: 'g1',
                    name: 'Bus 1',
                    trip,
                    members: [
                        { user_uuid: 'ana', user: { display_name: 'Ana', email: 'a@example.com' } },
                        { user_uuid: 'bo', user: { display_name: 'Bo', email: 'b@example.com' } },
                    ],
                    arrivals: [{ user_uuid: 'ana' }],
                },
            },
        ]);
        await service.checkMissedMeetings(now);
        expect(prisma.tripAlert.create).toHaveBeenCalledWith({
            data: expect.objectContaining({
                kind: 'MISSED_MEETING',
                dedupe_key: `missed:g1:${meetAt.toISOString()}`,
                message: '1 not at Harbour (Bus 1)',
                data: expect.objectContaining({ missing: [{ id: 'bo', name: 'Bo' }] }),
            }),
        });
        expect(notify.push).toHaveBeenCalledWith(['guide'], expect.objectContaining({ body: expect.stringContaining('Bo') }));
    });

    it('suggests swapping a rainy outdoor stop with a dry indoor one, and applies it in one tap', async () => {
        const { service, prisma, weather, itinerary, trip } = alertsSetup(now);
        const tomorrow = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
        const hike = item({ id: 'hike', title: 'Gorge hike', kind: 'STOP', outdoor: true, day: tomorrow, start_time: '10:00' });
        const museum = item({ id: 'museum', title: 'Museum', kind: 'STOP', outdoor: false, day: tomorrow, start_time: '15:00', lat: 35.4, lng: 25.2 });
        prisma.itineraryItem.findMany.mockResolvedValue([hike, museum]);
        weather.forecast.mockResolvedValue({ utc_offset_seconds: 7200, hourly: [] });
        weather.hourAt.mockImplementationOnce(() => ({ precipitation_probability: 80 })).mockImplementationOnce(() => ({ precipitation_probability: 10 }));
        await service.checkTripWeather(trip as never, now);
        const data = prisma.tripAlert.create.mock.calls[0][0].data;
        expect(data).toMatchObject({ kind: 'WEATHER', dedupe_key: `weather:hike:${tomorrow.toISOString().slice(0, 10)}:10:00`, data: { item_id: 'hike', swap_with_id: 'museum', probability: 80 } });
        // 10:00 local at UTC+2 is 08:00 UTC.
        expect(weather.hourAt.mock.calls[0][1]).toEqual(new Date(tomorrow.getTime() + 8 * 3_600_000));

        prisma.tripAlert.findUnique = jest.fn().mockResolvedValue({ ...data, id: 'w1', trip_uuid: 't1', resolved_at: null, trip: { id: 't1', name: 'Crete', org_uuid: 'o1' } });
        prisma.itineraryItem.findFirst.mockResolvedValueOnce(hike).mockResolvedValueOnce(museum);
        prisma.tripAlert.update.mockResolvedValue({ ...data, id: 'w1', trip, group: null, user: null, resolved_at: now, resolved_by_uuid: 'guide' });
        await service.applyWeather('guide', 'w1');
        expect(itinerary.swap).toHaveBeenCalledWith(trip, hike, museum);

        // Once the plan changed, the old suggestion is stale.
        prisma.itineraryItem.findFirst.mockResolvedValueOnce({ ...(hike as object), updated_at: new Date() }).mockResolvedValueOnce(museum);
        await expect(service.applyWeather('guide', 'w1')).rejects.toBeInstanceOf(ConflictException);
    });

    it('does not alert about rain below the threshold', async () => {
        const { service, prisma, weather, trip } = alertsSetup(now);
        const tomorrow = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
        prisma.itineraryItem.findMany.mockResolvedValue([item({ id: 'hike', outdoor: true, day: tomorrow, start_time: '10:00' })]);
        weather.forecast.mockResolvedValue({ utc_offset_seconds: 0, hourly: [] });
        weather.hourAt.mockReturnValue({ precipitation_probability: 30 });
        await service.checkTripWeather(trip as never, now);
        expect(prisma.tripAlert.create).not.toHaveBeenCalled();
    });
});

describe('AnnouncementsService', () => {
    it('texts the travellers the push did not reach when asked to', async () => {
        const trip = { id: 't1', org_uuid: 'o1', name: 'Crete' };
        const row = { id: 'n1', body: 'Bus leaves 9:00', group_uuid: null, author_uuid: 'guide', sms_fallback: true, recipients: 3, push_sent: 1, sms_sent: 2, created_at: new Date(), group: null };
        const prisma = {
            travelGroup: { findFirst: jest.fn() },
            organization: { findUniqueOrThrow: jest.fn().mockResolvedValue({ name: 'Aegean Tours', app_name: 'Aegean' }) },
            tripAnnouncement: { create: jest.fn().mockResolvedValue({ id: 'n1' }), update: jest.fn().mockResolvedValue(row) },
            user: { findMany: jest.fn().mockResolvedValue([{ id: 'guide', display_name: 'Guide', email: 'g@example.com' }]) },
        };
        const access = { staff: jest.fn().mockResolvedValue({ trip }), travellerIds: jest.fn().mockResolvedValue(['a', 'b', 'c']) };
        const notify = { push: jest.fn().mockResolvedValue(new Set(['a'])), text: jest.fn().mockResolvedValue(2), smsEnabled: true };
        const rateLimit = { consume: jest.fn() };
        const service = new AnnouncementsService(prisma as never, access as never, notify as never, rateLimit as never);
        const res = await service.create('guide', 't1', { body: 'Bus leaves 9:00', sms_fallback: true });
        expect(notify.push).toHaveBeenCalledWith(['a', 'b', 'c'], expect.objectContaining({ title: 'Aegean · Crete', body: 'Bus leaves 9:00' }));
        expect(notify.text).toHaveBeenCalledWith(['b', 'c'], 'Aegean: Bus leaves 9:00');
        expect(prisma.tripAnnouncement.update).toHaveBeenCalledWith(expect.objectContaining({ data: { push_sent: 1, sms_sent: 2 } }));
        expect(res).toMatchObject({ push_sent: 1, sms_sent: 2, author: 'Guide', sms_available: true });

        notify.text.mockClear();
        await service.create('guide', 't1', { body: 'No SMS' });
        expect(notify.text).not.toHaveBeenCalled();
    });
});

describe('AgencyContextService (AI guide grounding)', () => {
    it("puts the trip's own notes before the agency's", async () => {
        const prisma = {
            trip: {
                findUnique: jest.fn().mockResolvedValue({ id: 't1', org_uuid: 'o1', name: 'Crete', starts_on: day('2026-05-12'), ends_on: day('2026-05-18'), organization: { name: 'Aegean Tours' } }),
            },
            knowledgeEntry: {
                findMany: jest.fn().mockResolvedValue([
                    { title: 'Tipping', body: '10% is fine', trip_uuid: null },
                    { title: 'Hotel breakfast', body: '7-10 am', trip_uuid: 't1' },
                ]),
            },
        };
        const g = await new AgencyContextService(prisma as never).forTrip('t1');
        expect(prisma.knowledgeEntry.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { org_uuid: 'o1', OR: [{ trip_uuid: 't1' }, { trip_uuid: null }] } }));
        expect(g!.entries.map((e) => [e.scope, e.title])).toEqual([
            ['trip', 'Hotel breakfast'],
            ['agency', 'Tipping'],
        ]);
        expect(AgencyContextService.format(g!)).toContain('[Trip note] Hotel breakfast:\n7-10 am');
    });
});

describe('CustomersService CRM sync', () => {
    function setup(existing: object[]) {
        const prisma = {
            agencyCustomer: { findMany: jest.fn().mockResolvedValue(existing), create: jest.fn(), update: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'c1', ...data })) },
        };
        const profiles = { link: jest.fn().mockResolvedValue(undefined) };
        return { service: new CustomersService(prisma as never, {} as never, {} as never, profiles as never), prisma, profiles };
    }

    it('creates a customer the first time someone is invited', async () => {
        const { service, prisma } = setup([]);
        await service.upsert('o1', { email: 'ana@example.com', name: 'Ana' });
        expect(prisma.agencyCustomer.create).toHaveBeenCalledWith({ data: { org_uuid: 'o1', user_uuid: null, email: 'ana@example.com', phone: null, name: 'Ana' } });
    });

    it('links the account to the invited customer when they join, without overwriting', async () => {
        const { service, prisma, profiles } = setup([{ id: 'c1', user_uuid: null, email: 'ana@example.com', phone: null, name: 'Ana P.' }]);
        await service.upsert('o1', { userId: 'u1', email: 'ana@example.com', phone: '+3069', name: 'Ana' });
        expect(prisma.agencyCustomer.create).not.toHaveBeenCalled();
        // Their profile and the new account's emergency card become one record.
        expect(profiles.link).toHaveBeenCalledWith('c1', 'u1');
        expect(prisma.agencyCustomer.update).toHaveBeenCalledWith({ where: { id: 'c1' }, data: { user_uuid: 'u1', email: 'ana@example.com', phone: '+3069', name: 'Ana P.' } });
    });

    it("doesn't take a phone another customer already has", async () => {
        const { service, prisma } = setup([
            { id: 'c1', user_uuid: 'u1', email: 'ana@example.com', phone: null, name: null },
            { id: 'c2', user_uuid: null, email: null, phone: '+3069', name: 'Phone only' },
        ]);
        await service.upsert('o1', { userId: 'u1', phone: '+3069' });
        expect(prisma.agencyCustomer.update).toHaveBeenCalledWith({ where: { id: 'c1' }, data: expect.objectContaining({ phone: undefined }) });
    });
});
