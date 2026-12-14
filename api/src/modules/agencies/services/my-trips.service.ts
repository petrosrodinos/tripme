import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { GroupRole, ItineraryKind, TripAlertKind, type ItineraryItem, type Organization, type Trip } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AiService } from '@/integrations/ai/ai.service';
import { ErrorCodes } from '@/shared/config/error-codes';
import { Limits } from '@/shared/config/limits/limits.config';
import { RateLimitService } from '@/shared/services/rate-limit/rate-limit.service';
import { languageName, normalizeLanguage } from '@/shared/config/languages/languages.config';
import { nameOf } from '@/modules/groups/services/groups.service';
import { JournalService } from '@/modules/journal/journal.service';
import { AgencyContextService } from '@/modules/agency-context/agency-context.service';
import { ANNOUNCEMENT_INCLUDE, AnnouncementsService } from './announcements.service';
import { BrandingService } from './branding.service';
import { ITINERARY_ORDER, toItemView } from './itinerary.service';
import { PartnersService } from './partners.service';
import { TripAccessService } from './trip-access.service';
import { TripNotifyService } from './trip-notify.service';
import { DAY_MS, statusOf, toDay, todayUtc } from '../utils/trip-dates.utils';
import type { MyTripSummary, MyTripView, TripQuestionView, TripRecapView } from '../interfaces/workspace.interface';

const HOUR = 3_600_000;

/**
 * The traveller's side of an agency trip: the itinerary, announcements, partner extras, hotel card,
 * SOS, the AI guide that knows the trip (spec §12.8–12.11) and the branded recap afterwards.
 */
@Injectable()
export class MyTripsService {
    private readonly logger = new Logger(MyTripsService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly access: TripAccessService,
        private readonly branding: BrandingService,
        private readonly announcements: AnnouncementsService,
        private readonly partners: PartnersService,
        private readonly notify: TripNotifyService,
        private readonly journal: JournalService,
        private readonly ai: AiService,
        private readonly agencyContext: AgencyContextService,
        private readonly rateLimit: RateLimitService,
    ) {}

    /** Trips the user travels on (or guides), running and upcoming first. */
    async list(userId: string): Promise<MyTripSummary[]> {
        const memberships = await this.prisma.groupMember.findMany({
            where: { user_uuid: userId, group: { trip_uuid: { not: null } } },
            select: { group: { select: { id: true, name: true, trip: { include: { organization: true } } } } },
        });
        const byTrip = new Map<string, { trip: Trip & { organization: Organization }; groups: { id: string; name: string }[] }>();
        for (const m of memberships) {
            const t = m.group.trip!;
            const entry = byTrip.get(t.id) ?? { trip: t, groups: [] };
            entry.groups.push({ id: m.group.id, name: m.group.name });
            byTrip.set(t.id, entry);
        }
        const staff = await this.prisma.organizationMember.findMany({ where: { user_uuid: userId }, select: { org_uuid: true, role: true } });
        const staffRole = new Map(staff.map((s) => [s.org_uuid, s.role]));
        const out = await Promise.all(
            [...byTrip.values()].map(async ({ trip, groups }) => ({
                id: trip.id,
                name: trip.name,
                description: trip.description,
                starts_on: toDay(trip.starts_on),
                ends_on: toDay(trip.ends_on),
                status: statusOf(trip),
                groups,
                branding: await this.branding.of(trip.organization),
                staff_role: staffRole.get(trip.org_uuid) ?? null,
            })),
        );
        const rank = { ongoing: 0, upcoming: 1, past: 2 } as const;
        return out.sort((a, b) => rank[a.status] - rank[b.status] || (a.status === 'past' ? b.starts_on.localeCompare(a.starts_on) : a.starts_on.localeCompare(b.starts_on)));
    }

    async get(userId: string, tripId: string): Promise<MyTripView> {
        const { trip, groupIds, staffRole } = await this.access.traveller(userId, tripId);
        const org = await this.prisma.organization.findUniqueOrThrow({ where: { id: trip.org_uuid } });
        // Staff who aren't in a group see the whole trip; travellers see the trip-wide entries and their groups'.
        const groupFilter = staffRole && !groupIds.length ? {} : { OR: [{ group_uuid: null }, { group_uuid: { in: groupIds } }] };
        const [groups, items, announcements, guides, sos, card] = await Promise.all([
            this.prisma.travelGroup.findMany({ where: { id: { in: groupIds } }, select: { id: true, name: true } }),
            this.prisma.itineraryItem.findMany({ where: { trip_uuid: tripId, ...groupFilter }, orderBy: ITINERARY_ORDER }),
            this.prisma.tripAnnouncement.findMany({ where: { trip_uuid: tripId, ...groupFilter }, include: ANNOUNCEMENT_INCLUDE, orderBy: { created_at: 'desc' }, take: 30 }),
            this.prisma.groupMember.findMany({
                where: { role: GroupRole.GUIDE, group: groupIds.length ? { id: { in: groupIds } } : { trip_uuid: tripId } },
                select: { group: { select: { name: true } }, user: { select: { id: true, display_name: true, email: true, phone: true } } },
            }),
            this.prisma.tripAlert.findFirst({ where: { trip_uuid: tripId, user_uuid: userId, kind: TripAlertKind.SOS, resolved_at: null }, select: { id: true, created_at: true } }),
            this.prisma.emergencyCard.findUnique({ where: { user_uuid: userId }, select: { user_uuid: true } }),
        ]);
        // What the agency keeps about each guide: their title and the languages they guide in.
        const profiles = await this.prisma.organizationMember.findMany({
            where: { org_uuid: trip.org_uuid, user_uuid: { in: guides.map((g) => g.user.id) } },
            select: { user_uuid: true, job_title: true, languages: true },
        });
        const profileOf = new Map(profiles.map((p) => [p.user_uuid, p]));
        const status = statusOf(trip);
        return {
            id: trip.id,
            name: trip.name,
            description: trip.description,
            starts_on: toDay(trip.starts_on),
            ends_on: toDay(trip.ends_on),
            status,
            groups,
            branding: await this.branding.of(org),
            staff_role: staffRole,
            itinerary: items.map(toItemView),
            announcements: await this.announcements.toViews(announcements),
            partners: await this.partners.forTrip(trip.org_uuid, tripId, userId),
            guides: guides.map((g) => ({
                id: g.user.id,
                name: nameOf(g.user) ?? 'Guide',
                phone: g.user.phone,
                group_name: g.group.name,
                job_title: profileOf.get(g.user.id)?.job_title ?? null,
                languages: profileOf.get(g.user.id)?.languages ?? null,
            })),
            hotel: this.hotelFor(items),
            open_sos: sos,
            has_emergency_card: !!card,
            can_ask: this.ai.isAvailable(),
            recap_available: status !== 'upcoming',
        };
    }

    /** Tonight's hotel: the latest hotel entry on or before today, else the first one. */
    private hotelFor(items: ItineraryItem[]) {
        const hotels = items.filter((i) => i.kind === ItineraryKind.HOTEL);
        if (!hotels.length) return null;
        const today = todayUtc().getTime();
        const past = hotels.filter((h) => h.day.getTime() <= today);
        return toItemView(past.length ? past[past.length - 1] : hotels[0]);
    }

    // ───────────── Ask your guide ─────────────

    async questions(userId: string, tripId: string): Promise<TripQuestionView[]> {
        await this.access.traveller(userId, tripId);
        const rows = await this.prisma.tripQuestion.findMany({ where: { trip_uuid: tripId, user_uuid: userId }, orderBy: { created_at: 'asc' }, take: 100 });
        return rows.map(toQuestion);
    }

    /** Answers from the trip's itinerary, announcements, partner places and the agency's notes, never invented. */
    async ask(userId: string, tripId: string, question: string, rawLang?: string): Promise<TripQuestionView> {
        const view = await this.get(userId, tripId);
        if (!this.ai.isAvailable()) throw new ServiceUnavailableException({ message: 'Your guide is unavailable right now', code: ErrorCodes.Agencies.AI_UNAVAILABLE });
        this.rateLimit.consume(`trip-ask:${userId}`, Limits.agency.tripQuestionsPerHour, HOUR, 'You have asked a lot of questions — try again in a while.');
        const [grounding, prefs, history] = await Promise.all([
            this.agencyContext.forTrip(tripId),
            this.prisma.userPreference.findUnique({ where: { user_uuid: userId }, select: { language: true } }),
            this.prisma.tripQuestion.findMany({ where: { trip_uuid: tripId, user_uuid: userId, failed: false }, orderBy: { created_at: 'desc' }, take: 6 }),
        ]);
        const language = normalizeLanguage(rawLang ?? prefs?.language);
        const agencyName = view.branding.app_name ?? view.branding.name;
        const context = this.tripContext(view, grounding ? AgencyContextService.format(grounding) : null);
        const system = [
            `You are the AI guide of ${agencyName}, answering a traveller on the trip "${view.name}". Today is ${new Date().toISOString().slice(0, 10)}.`,
            '- Answer ONLY from the TRIP CONTEXT: the itinerary, announcements, extras and the agency notes. Newer announcements override the itinerary.',
            "- If the context doesn't answer it, say so plainly and suggest asking the guide (give the guide's name and phone when known). Never invent times, places or prices.",
            '- For emergencies, tell them to use the SOS button in the app and call local emergency services (112 in the EU).',
            `- Answer in ${languageName(language)} unless the question is in another language; then use the question's language.`,
            '- Short and practical: 20–120 words, plain text, no markdown headings or links.',
        ].join('\n');
        const messages = [
            ...history.reverse().flatMap((h) => [
                { role: 'user' as const, content: h.question },
                { role: 'assistant' as const, content: h.answer },
            ]),
            { role: 'user' as const, content: `TRIP CONTEXT:\n${context}\n\nQUESTION:\n${question}` },
        ];
        try {
            const res = await this.ai.generateText({ model: this.ai.models.qa, sku: 'trip_guide', system, messages, maxOutputTokens: 700, timeoutMs: 45_000 });
            const row = await this.prisma.tripQuestion.create({ data: { trip_uuid: tripId, user_uuid: userId, question, answer: res.text.trim() } });
            return toQuestion(row);
        } catch (e) {
            this.logger.warn(`Trip guide answer failed: ${(e as Error).message}`);
            const row = await this.prisma.tripQuestion.create({ data: { trip_uuid: tripId, user_uuid: userId, question, answer: '', failed: true } });
            return toQuestion(row);
        }
    }

    private tripContext(v: MyTripView, notes: string | null): string {
        const item = (i: MyTripView['itinerary'][number]) =>
            `- ${i.day}${i.start_time ? ` ${i.start_time}${i.end_time ? `–${i.end_time}` : ''}` : ''} [${i.kind}] ${i.title}${i.place_name ? ` @ ${i.place_name}` : ''}${i.address ? ` (${i.address})` : ''}${i.notes ? ` — ${i.notes}` : ''}`;
        return [
            `Trip: ${v.name}, ${v.starts_on} to ${v.ends_on}. Agency: ${v.branding.name}${v.branding.support_phone ? `, phone ${v.branding.support_phone}` : ''}.`,
            v.groups.length && `Traveller's group: ${v.groups.map((g) => g.name).join(', ')}.`,
            v.guides.length && `Guides: ${v.guides.map((g) => `${g.name} (${[g.job_title, g.group_name, g.languages && `speaks ${g.languages}`, g.phone].filter(Boolean).join(', ')})`).join('; ')}.`,
            v.hotel && `Hotel: ${v.hotel.title}${v.hotel.address ? `, ${v.hotel.address}` : ''}${v.hotel.local_address ? ` / ${v.hotel.local_address}` : ''}.`,
            v.itinerary.length ? `Itinerary:\n${v.itinerary.map(item).join('\n')}` : 'Itinerary: none yet.',
            v.announcements.length && `Announcements (newest first):\n${v.announcements.map((a) => `- ${a.created_at.toISOString().slice(0, 16).replace('T', ' ')} UTC: ${a.body}`).join('\n')}`,
            v.partners.length &&
                `Optional extras (bookable in the app):\n${v.partners.map((p) => `- ${p.name} (${p.category.toLowerCase()})${p.price_text ? `, ${p.price_text}` : ''}${p.description ? `: ${p.description}` : ''}`).join('\n')}`,
            notes && `Agency notes:\n${notes}`,
        ]
            .filter(Boolean)
            .join('\n\n');
    }

    // ───────────── Recap ─────────────

    /** The traveller's journal for the trip's dates, in the agency's branding, with a review request and the next-trip offer. */
    async recap(userId: string, tripId: string): Promise<TripRecapView> {
        const { trip } = await this.access.traveller(userId, tripId);
        const org = await this.prisma.organization.findUniqueOrThrow({ where: { id: trip.org_uuid } });
        const journal = await this.journal.recap(userId, { from: toDay(trip.starts_on), to: toDay(trip.ends_on) });
        const photos = journal.places.filter((p) => p.photo_url).length;
        return {
            trip: { id: trip.id, name: trip.name, starts_on: toDay(trip.starts_on), ends_on: toDay(trip.ends_on) },
            branding: await this.branding.of(org),
            places: journal.places.map((p) => ({ id: p.place_id, name: p.name, category: p.category, city: p.city, visited_at: p.visited_at, note: p.note, photo_url: p.photo_url })),
            static_map: journal.static_map,
            stats: { places: journal.places.length, photos, days: Math.round((trip.ends_on.getTime() - trip.starts_on.getTime()) / DAY_MS) + 1 },
            review_url: trip.review_url ?? org.review_url,
            next_trip: trip.next_trip_title ? { title: trip.next_trip_title, text: trip.next_trip_text, url: trip.next_trip_url } : null,
        };
    }

    /** The day after a trip ends, every traveller is told their recap is ready. */
    @Cron(CronExpression.EVERY_HOUR)
    async sendRecaps(now = new Date()) {
        try {
            const today = todayUtc();
            const trips = await this.prisma.trip.findMany({ where: { recap_sent_at: null, ends_on: { lt: today, gte: new Date(today.getTime() - 3 * DAY_MS) } }, include: { organization: true } });
            for (const trip of trips) {
                const claimed = await this.prisma.trip.updateMany({ where: { id: trip.id, recap_sent_at: null }, data: { recap_sent_at: now } });
                if (!claimed.count) continue;
                const users = await this.access.travellerIds(trip.id);
                const sender = trip.organization.app_name ?? trip.organization.name;
                await this.notify.push(users, {
                    title: `${sender}: your ${trip.name} recap`,
                    body: 'Your places and photos from the trip, on one page. Thanks for travelling with us!',
                    url: `/trip/${trip.id}/recap`,
                    tag: `recap-${trip.id}`,
                });
                this.logger.log(`Recap ready for trip ${trip.id}: pushed to ${users.length} traveller(s)`);
            }
        } catch (e) {
            this.logger.warn(`Recap notifications failed: ${(e as Error).message}`);
        }
    }
}

const toQuestion = (r: { id: string; question: string; answer: string; failed: boolean; created_at: Date }): TripQuestionView => ({
    id: r.id,
    question: r.question,
    answer: r.answer,
    failed: r.failed,
    created_at: r.created_at,
});
