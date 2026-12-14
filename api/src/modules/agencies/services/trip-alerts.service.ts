import { ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { GroupRole, Prisma, TripAlertKind, type ItineraryItem, type Trip, type TripAlert } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { ErrorCodes } from '@/shared/config/error-codes';
import { Limits } from '@/shared/config/limits/limits.config';
import { haversineMeters, type LatLng } from '@/shared/utils/geo/geo.utils';
import { WeatherService } from '@/modules/weather/weather.service';
import { nameOf } from '@/modules/groups/services/groups.service';
import { TripGroupEvents, type TravellerLocationEvent } from '@/modules/groups/groups.events';
import { AgenciesService } from './agencies.service';
import { ItineraryService } from './itinerary.service';
import { TripAccessService } from './trip-access.service';
import { TripNotifyService } from './trip-notify.service';
import { DAY_MS, isRunning, toDay, todayUtc } from '../utils/trip-dates.utils';
import type { SosDto } from '../dto/workspace.dto';
import type { AlertQueryType } from '../dto/workspace-query.schema';
import type { TripAlertView } from '../interfaces/workspace.interface';

const L = Limits.agency;
const FRESH_LOCATION_MS = 15 * 60_000;
const ALERT_INCLUDE = {
    trip: { select: { id: true, name: true } },
    group: { select: { id: true, name: true } },
    user: { select: { id: true, display_name: true, email: true, phone: true } },
} as const;
type AlertRow = Prisma.TripAlertGetPayload<{ include: typeof ALERT_INCLUDE }>;

const median = (xs: number[]) => {
    const s = [...xs].sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * Safety and operations alerts (spec §12.10) for the trip's guides and owners: SOS from a traveller,
 * a traveller drifting away from the group, travellers missing the meeting point, and rain on an
 * outdoor stop with a one-tap swap for an indoor one.
 */
@Injectable()
export class TripAlertsService {
    private readonly logger = new Logger(TripAlertsService.name);
    private weatherRunning = false;

    constructor(
        private readonly prisma: PrismaService,
        private readonly agencies: AgenciesService,
        private readonly access: TripAccessService,
        private readonly notify: TripNotifyService,
        private readonly itinerary: ItineraryService,
        private readonly weather: WeatherService,
    ) {}

    // ───────────── Staff ─────────────

    async listForAgency(userId: string, orgId: string, q: AlertQueryType) {
        await this.agencies.assertStaff(orgId, userId);
        return this.page({ trip: { org_uuid: orgId }, ...(q.trip_id ? { trip_uuid: q.trip_id } : {}) }, q);
    }

    async listForTrip(userId: string, tripId: string, q: AlertQueryType) {
        await this.access.staff(userId, tripId);
        return this.page({ trip_uuid: tripId }, q);
    }

    async resolve(userId: string, alertId: string) {
        const alert = await this.findForStaff(userId, alertId);
        if (alert.resolved_at) return this.toView(alert);
        const row = await this.prisma.tripAlert.update({ where: { id: alertId }, data: { resolved_at: new Date(), resolved_by_uuid: userId }, include: ALERT_INCLUDE });
        return this.toView(row);
    }

    /** Applies a weather suggestion: the outdoor stop and the indoor one trade places, travellers are told. */
    async applyWeather(userId: string, alertId: string) {
        const alert = await this.findForStaff(userId, alertId);
        const data = alert.data as { item_id?: string; swap_with_id?: string | null; item_updated_at?: string; swap_updated_at?: string };
        if (alert.kind !== TripAlertKind.WEATHER || !data.item_id || !data.swap_with_id || alert.resolved_at) {
            throw new ConflictException({ message: 'This suggestion can no longer be applied', code: ErrorCodes.Agencies.SUGGESTION_STALE });
        }
        const [a, b] = await Promise.all([
            this.prisma.itineraryItem.findFirst({ where: { id: data.item_id, trip_uuid: alert.trip_uuid } }),
            this.prisma.itineraryItem.findFirst({ where: { id: data.swap_with_id, trip_uuid: alert.trip_uuid } }),
        ]);
        if (!a || !b || a.updated_at.toISOString() !== data.item_updated_at || b.updated_at.toISOString() !== data.swap_updated_at) {
            throw new ConflictException({ message: 'The itinerary changed since this suggestion — check it again', code: ErrorCodes.Agencies.SUGGESTION_STALE });
        }
        const trip = await this.prisma.trip.findUniqueOrThrow({ where: { id: alert.trip_uuid } });
        await this.itinerary.swap(trip, a, b);
        const row = await this.prisma.tripAlert.update({
            where: { id: alertId },
            data: { resolved_at: new Date(), resolved_by_uuid: userId, data: { ...data, applied: true } },
            include: ALERT_INCLUDE,
        });
        return this.toView(row);
    }

    // ───────────── SOS (travellers) ─────────────

    async sos(userId: string, tripId: string, dto: SosDto) {
        const { trip, groupIds } = await this.access.traveller(userId, tripId);
        if (!groupIds.length) throw new ForbiddenException({ message: "Only the trip's travellers can send an SOS", code: ErrorCodes.Agencies.NOT_ON_TRIP });
        const open = await this.prisma.tripAlert.findFirst({ where: { trip_uuid: tripId, user_uuid: userId, kind: TripAlertKind.SOS, resolved_at: null }, include: ALERT_INCLUDE });
        if (open) return this.toView(open);
        const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { display_name: true, email: true, phone: true } });
        const name = nameOf(user) ?? 'A traveller';
        const row = await this.prisma.tripAlert.create({
            data: {
                trip_uuid: tripId,
                group_uuid: groupIds[0],
                user_uuid: userId,
                kind: TripAlertKind.SOS,
                message: dto.message ? `SOS from ${name}: ${dto.message}` : `SOS from ${name}`,
                lat: dto.lat ?? null,
                lng: dto.lng ?? null,
                data: { accuracy: dto.accuracy ?? null, phone: user.phone },
            },
            include: ALERT_INCLUDE,
        });
        await this.alertResponders(trip, groupIds[0], {
            title: `🆘 SOS · ${trip.name}`,
            body: `${row.message}${user.phone ? ` · ${user.phone}` : ''}`,
            url: `/console/alerts?agency=${trip.org_uuid}`,
            tag: `sos-${row.id}`,
        });
        return this.toView(row);
    }

    /** The traveller is safe after all. */
    async cancelSos(userId: string, tripId: string) {
        const { trip } = await this.access.traveller(userId, tripId);
        const open = await this.prisma.tripAlert.findMany({ where: { trip_uuid: tripId, user_uuid: userId, kind: TripAlertKind.SOS, resolved_at: null } });
        if (!open.length) return { cancelled: 0 };
        await this.prisma.tripAlert.updateMany({ where: { id: { in: open.map((a) => a.id) } }, data: { resolved_at: new Date(), resolved_by_uuid: userId } });
        const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { display_name: true, email: true } });
        await this.alertResponders(trip, open[0].group_uuid, {
            title: `SOS cancelled · ${trip.name}`,
            body: `${nameOf(user)} says they're OK.`,
            url: `/console/alerts?agency=${trip.org_uuid}`,
            tag: `sos-${open[0].id}`,
        });
        return { cancelled: open.length };
    }

    // ───────────── Drift ─────────────

    /** A traveller further from their group than the trip allows; back within range clears it. */
    @OnEvent(TripGroupEvents.TRAVELLER_LOCATION)
    async onLocation(ev: TravellerLocationEvent) {
        try {
            for (const groupId of ev.groupIds) await this.checkDrift(ev.userId, ev.point, groupId);
        } catch (e) {
            this.logger.warn(`Drift check failed: ${(e as Error).message}`);
        }
    }

    async checkDrift(userId: string, point: LatLng, groupId: string, now = new Date()) {
        const group = await this.prisma.travelGroup.findUnique({ where: { id: groupId }, select: { id: true, name: true, trip: true } });
        const trip = group?.trip;
        if (!trip?.drift_alert_m || !isRunning(trip, now)) return;
        const others = await this.prisma.groupMember.findMany({
            where: { group_uuid: groupId, sharing_enabled: true, user_uuid: { not: userId }, user: { location: { updated_at: { gt: new Date(now.getTime() - FRESH_LOCATION_MS) } } } },
            select: { role: true, user: { select: { location: { select: { lat: true, lng: true } } } } },
        });
        // Where the group is: the guides when they share, otherwise everyone else who shares.
        const guides = others.filter((o) => o.role === GroupRole.GUIDE);
        const pool = (guides.length ? guides : others).map((o) => o.user.location!).filter(Boolean);
        if (!pool.length) return;
        const centre = { lat: median(pool.map((p) => p.lat)), lng: median(pool.map((p) => p.lng)) };
        const distance = Math.round(haversineMeters(point, centre));
        const open = await this.prisma.tripAlert.findFirst({ where: { group_uuid: groupId, user_uuid: userId, kind: TripAlertKind.DRIFT, resolved_at: null } });
        if (distance <= trip.drift_alert_m) {
            if (open) await this.prisma.tripAlert.update({ where: { id: open.id }, data: { resolved_at: now, data: { ...(open.data as object), back_at: now.toISOString() } } });
            return;
        }
        if (open) return;
        const recent = await this.prisma.tripAlert.findFirst({
            where: { group_uuid: groupId, user_uuid: userId, kind: TripAlertKind.DRIFT, created_at: { gt: new Date(now.getTime() - L.driftCooldownMs) } },
        });
        if (recent) return;
        const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { display_name: true, email: true } });
        const label = distance >= 1000 ? `${(distance / 1000).toFixed(1)} km` : `${distance} m`;
        await this.prisma.tripAlert.create({
            data: {
                trip_uuid: trip.id,
                group_uuid: groupId,
                user_uuid: userId,
                kind: TripAlertKind.DRIFT,
                message: `${nameOf(user)} is ${label} from ${group!.name}`,
                lat: point.lat,
                lng: point.lng,
                data: { distance_m: distance },
            },
        });
        await this.alertResponders(trip, groupId, {
            title: `Traveller away from the group · ${trip.name}`,
            body: `${nameOf(user)} is ${label} from ${group!.name}.`,
            url: `/groups/${groupId}`,
            tag: `drift-${groupId}-${userId}`,
        });
    }

    // ───────────── Missed meeting point ─────────────

    @Cron(CronExpression.EVERY_5_MINUTES)
    async checkMissedMeetings(now = new Date()) {
        try {
            const points = await this.prisma.groupMeetingPoint.findMany({
                where: { meet_at: { gte: new Date(now.getTime() - 60 * 60_000), lte: new Date(now.getTime() - L.missedMeetingGraceMs) }, group: { trip_uuid: { not: null } } },
                select: {
                    name: true,
                    meet_at: true,
                    group: {
                        select: {
                            id: true,
                            name: true,
                            trip: true,
                            members: { where: { role: GroupRole.MEMBER }, select: { user_uuid: true, user: { select: { display_name: true, email: true } } } },
                            arrivals: { select: { user_uuid: true } },
                        },
                    },
                },
            });
            for (const p of points) {
                const trip = p.group.trip;
                if (!trip || !isRunning(trip, now)) continue;
                const here = new Set(p.group.arrivals.map((a) => a.user_uuid));
                const missing = p.group.members.filter((m) => !here.has(m.user_uuid));
                if (!missing.length) continue;
                const key = `missed:${p.group.id}:${p.meet_at!.toISOString()}`;
                const message = `${missing.length} not at ${p.name} (${p.group.name})`;
                const created = await this.prisma.tripAlert
                    .create({
                        data: {
                            trip_uuid: trip.id,
                            group_uuid: p.group.id,
                            kind: TripAlertKind.MISSED_MEETING,
                            message,
                            dedupe_key: key,
                            data: { meeting_point: p.name, meet_at: p.meet_at!.toISOString(), missing: missing.map((m) => ({ id: m.user_uuid, name: nameOf(m.user) })) },
                        },
                    })
                    .catch((e) => (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002' ? null : Promise.reject(e)));
                if (!created) continue;
                const names = missing
                    .slice(0, 4)
                    .map((m) => nameOf(m.user))
                    .join(', ');
                await this.alertResponders(trip, p.group.id, {
                    title: `Missed meeting point · ${p.group.name}`,
                    body: `${message}: ${names}${missing.length > 4 ? '…' : ''}`,
                    url: `/groups/${p.group.id}`,
                    tag: `missed-${p.group.id}`,
                });
            }
        } catch (e) {
            this.logger.warn(`Missed meeting check failed: ${(e as Error).message}`);
        }
    }

    // ───────────── Weather-aware replanning ─────────────

    @Cron('0 10 * * * *')
    async checkWeather(now = new Date()) {
        if (this.weatherRunning) return;
        this.weatherRunning = true;
        try {
            const horizon = new Date(now.getTime() + L.weatherLookaheadHours * 3_600_000);
            const trips = await this.prisma.trip.findMany({ where: { starts_on: { lte: horizon }, ends_on: { gte: new Date(todayUtc().getTime() - DAY_MS) } } });
            for (const trip of trips) await this.checkTripWeather(trip, now);
        } catch (e) {
            this.logger.warn(`Weather check failed: ${(e as Error).message}`);
        } finally {
            this.weatherRunning = false;
        }
    }

    async checkTripWeather(trip: Trip, now = new Date()) {
        const items = await this.prisma.itineraryItem.findMany({ where: { trip_uuid: trip.id, start_time: { not: null } }, orderBy: [{ day: 'asc' }, { start_time: 'asc' }] });
        const horizon = now.getTime() + L.weatherLookaheadHours * 3_600_000;
        for (const item of items.filter((i) => i.outdoor && i.lat != null && i.lng != null)) {
            const forecast = await this.weather.forecast({ lat: item.lat!, lng: item.lng! }).catch(() => null);
            if (!forecast) continue;
            const at = this.instant(item, forecast.utc_offset_seconds);
            if (at.getTime() < now.getTime() || at.getTime() > horizon) continue;
            const hour = this.weather.hourAt(forecast, at);
            const probability = hour?.precipitation_probability ?? 0;
            if (probability < L.weatherRainThreshold) continue;
            const key = `weather:${item.id}:${toDay(item.day)}:${item.start_time}`;
            if (await this.prisma.tripAlert.findUnique({ where: { dedupe_key: key } })) continue;
            const swap = await this.swapCandidate(item, items, forecast.utc_offset_seconds, now);
            const when = `${item.day.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })} ${item.start_time}`;
            const message = swap
                ? `Rain likely at ${item.title} (${when}, ${probability}%). Swap with ${swap.title}?`
                : `Rain likely at ${item.title} (${when}, ${probability}%). No indoor stop to swap with.`;
            const created = await this.prisma.tripAlert
                .create({
                    data: {
                        trip_uuid: trip.id,
                        group_uuid: item.group_uuid,
                        kind: TripAlertKind.WEATHER,
                        message,
                        dedupe_key: key,
                        lat: item.lat,
                        lng: item.lng,
                        data: {
                            item_id: item.id,
                            item_title: item.title,
                            item_when: when,
                            item_updated_at: item.updated_at.toISOString(),
                            probability,
                            swap_with_id: swap?.id ?? null,
                            swap_title: swap?.title ?? null,
                            swap_when: swap ? `${swap.day.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })} ${swap.start_time}` : null,
                            swap_updated_at: swap?.updated_at.toISOString() ?? null,
                        },
                    },
                })
                .catch((e) => (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002' ? null : Promise.reject(e)));
            if (created)
                await this.alertResponders(trip, item.group_uuid, {
                    title: `Rain on the plan · ${trip.name}`,
                    body: message,
                    url: `/console/alerts?agency=${trip.org_uuid}`,
                    tag: `weather-${item.id}`,
                });
        }
    }

    /** An indoor stop for the same travellers, later that day or on a following day, that isn't itself in the rain. */
    private async swapCandidate(item: ItineraryItem, items: ItineraryItem[], offsetS: number, now: Date) {
        const candidates = items.filter(
            (c) =>
                c.id !== item.id &&
                !c.outdoor &&
                (c.kind === 'STOP' || c.kind === 'MEAL') &&
                c.group_uuid === item.group_uuid &&
                this.instant(c, offsetS).getTime() > now.getTime() &&
                c.day.getTime() >= item.day.getTime(),
        );
        candidates.sort(
            (a, b) => Math.abs(this.instant(a, offsetS).getTime() - this.instant(item, offsetS).getTime()) - Math.abs(this.instant(b, offsetS).getTime() - this.instant(item, offsetS).getTime()),
        );
        for (const c of candidates.slice(0, 5)) {
            if (c.lat == null || c.lng == null) return c;
            const f = await this.weather.forecast({ lat: c.lat, lng: c.lng }).catch(() => null);
            // The outdoor stop moves to the indoor one's time: only swap when that slot is dry.
            const h = f ? this.weather.hourAt(f, this.instant(c, offsetS)) : null;
            if (!h || (h.precipitation_probability ?? 0) < L.weatherRainThreshold) return c;
        }
        return null;
    }

    /** The entry's local day + start time as an instant, using the place's UTC offset. */
    private instant(item: Pick<ItineraryItem, 'day' | 'start_time'>, offsetS: number) {
        const [h, m] = (item.start_time ?? '12:00').split(':').map(Number);
        return new Date(item.day.getTime() + (h * 60 + m) * 60_000 - offsetS * 1000);
    }

    // ───────────── Internals ─────────────

    private async alertResponders(trip: Trip, groupId: string | null, payload: { title: string; body: string; url: string; tag: string }) {
        const ids = await this.access.responderIds(trip, groupId);
        await this.notify.push(ids, payload).catch((e) => this.logger.warn(`Alert push failed: ${(e as Error).message}`));
    }

    private async findForStaff(userId: string, alertId: string) {
        const alert = await this.prisma.tripAlert.findUnique({ where: { id: alertId }, include: { ...ALERT_INCLUDE, trip: { select: { id: true, name: true, org_uuid: true } } } });
        if (!alert) throw new NotFoundException('Alert not found');
        await this.agencies.assertStaff(alert.trip.org_uuid, userId).catch(() => {
            throw new NotFoundException('Alert not found');
        });
        return alert;
    }

    private async page(where: Prisma.TripAlertWhereInput, q: AlertQueryType) {
        const full: Prisma.TripAlertWhereInput = { ...where, ...(q.status === 'open' ? { resolved_at: null } : q.status === 'resolved' ? { resolved_at: { not: null } } : {}) };
        const [rows, total] = await Promise.all([
            this.prisma.tripAlert.findMany({ where: full, include: ALERT_INCLUDE, orderBy: [{ created_at: 'desc' }], skip: (q.page - 1) * q.limit, take: q.limit }),
            this.prisma.tripAlert.count({ where: full }),
        ]);
        const views = await Promise.all(rows.map((r) => this.toView(r)));
        // SOS first among open alerts.
        if (q.status === 'open') views.sort((a, b) => Number(b.kind === 'SOS') - Number(a.kind === 'SOS'));
        const totalPages = Math.ceil(total / q.limit);
        return { data: views, pagination: { total, page: q.page, limit: q.limit, total_pages: totalPages, has_next: q.page < totalPages, has_prev: q.page > 1 } };
    }

    async toView(r: AlertRow | (TripAlert & Omit<AlertRow, keyof TripAlert>)): Promise<TripAlertView> {
        let resolvedBy: string | null = null;
        if (r.resolved_by_uuid && r.resolved_by_uuid !== r.user_uuid) {
            const u = await this.prisma.user.findUnique({ where: { id: r.resolved_by_uuid }, select: { display_name: true, email: true } });
            resolvedBy = nameOf(u);
        } else if (r.resolved_at) resolvedBy = r.resolved_by_uuid ? (nameOf(r.user) ?? null) : 'Automatically';
        return {
            id: r.id,
            kind: r.kind,
            message: r.message,
            trip: { id: r.trip.id, name: r.trip.name },
            group: r.group ? { id: r.group.id, name: r.group.name } : null,
            traveller: r.user ? { id: r.user.id, name: nameOf(r.user) ?? 'Traveller', phone: r.user.phone } : null,
            lat: r.lat,
            lng: r.lng,
            data: r.kind === TripAlertKind.MISSED_MEETING ? await this.missedDetails(r) : ((r.data ?? {}) as Record<string, unknown>),
            created_at: r.created_at,
            resolved_at: r.resolved_at,
            resolved_by: resolvedBy,
        };
    }

    /**
     * A missed-meeting alert only stores who was missing when it fired; read the rest fresh so staff
     * can act: how to reach each guest, whether they have turned up since, and (only when they share
     * it with the group) where they were last seen and how far that is from the meeting point.
     */
    private async missedDetails(r: AlertRow | (TripAlert & Omit<AlertRow, keyof TripAlert>)): Promise<Record<string, unknown>> {
        const data = (r.data ?? {}) as Record<string, unknown>;
        const stored = (Array.isArray(data.missing) ? data.missing : []) as { id: string; name: string | null }[];
        if (!r.group_uuid || !stored.length) return data;
        const ids = stored.map((m) => m.id);
        const [point, members, arrivals] = await Promise.all([
            this.prisma.groupMeetingPoint.findUnique({ where: { group_uuid: r.group_uuid }, select: { name: true, lat: true, lng: true, address: true } }),
            this.prisma.groupMember.findMany({
                where: { group_uuid: r.group_uuid, user_uuid: { in: ids } },
                select: { user_uuid: true, sharing_enabled: true, user: { select: { email: true, phone: true, location: { select: { lat: true, lng: true, updated_at: true } } } } },
            }),
            this.prisma.groupArrival.findMany({ where: { group_uuid: r.group_uuid, user_uuid: { in: ids } }, select: { user_uuid: true, arrived_at: true } }),
        ]);
        const byUser = new Map(members.map((m) => [m.user_uuid, m]));
        const arrived = new Map(arrivals.map((a) => [a.user_uuid, a.arrived_at]));
        const missing = stored.map((m) => {
            const member = byUser.get(m.id);
            const loc = member?.sharing_enabled ? member.user.location : null;
            return {
                id: m.id,
                name: m.name,
                email: member?.user.email ?? null,
                phone: member?.user.phone ?? null,
                in_group: !!member,
                arrived_at: arrived.get(m.id)?.toISOString() ?? null,
                sharing: member?.sharing_enabled ?? false,
                last_seen: loc ? { lat: loc.lat, lng: loc.lng, at: loc.updated_at.toISOString() } : null,
                distance_m: loc && point ? Math.round(haversineMeters({ lat: loc.lat, lng: loc.lng }, { lat: point.lat, lng: point.lng })) : null,
            };
        });
        return { ...data, missing, meeting: point ?? null };
    }
}
