import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import type { PlaceCategory } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { GoogleRoutesService } from '@/integrations/google/routes/google-routes.service';
import { TimezoneService } from '@/integrations/timezone/timezone.service';
import { defaultVisitMinutes } from '@/shared/config/categories/categories.config';
import { Limits } from '@/shared/config/limits/limits.config';
import { checkVisit, localHHmm, toLocalMs, VisitStatuses, type VisitCheck } from '@/shared/utils/time/opening-hours.utils';
import { PlaceSourcesService } from '@/modules/places/services/place-sources.service';
import type { CachedHours } from '@/modules/places/services/place-store.service';
import type { TravelModeType } from '../dto/route.dto';

export interface ScheduleWaypoint {
    label: string;
    lat: number;
    lng: number;
    place_id?: string;
    google_place_id?: string;
}

export interface ScheduleStop extends ScheduleWaypoint {
    visit_minutes?: number;
    category?: string;
    why?: string;
    is_break?: boolean;
}

export interface ScheduleInput {
    origin: ScheduleWaypoint;
    destination: ScheduleWaypoint;
    stops: ScheduleStop[];
    mode: TravelModeType;
    departure_at?: string | Date | null;
    lang?: string;
}

export interface ScheduledStop extends ScheduleStop {
    index: number;
    visit_minutes: number;
    arrival_at: string;
    leave_at: string;
    arrival_local: string;
    leave_local: string;
    travel_from_previous_s: number;
    check: VisitCheck;
    issue: boolean;
    message: string | null;
}

export interface ScheduleResult {
    departure_at: string;
    end_at: string;
    end_local: string;
    total_s: number;
    travel_s: number;
    utc_offset_minutes: number;
    issues: number;
    stops: ScheduledStop[];
    legs_s: number[];
}

export const ISSUE_STATUSES = new Set<string>([VisitStatuses.CLOSES_DURING, VisitStatuses.NOT_OPEN_YET, VisitStatuses.CLOSED]);

/** Human text for a visit check (§3.8). */
export function visitMessage(c: VisitCheck): string | null {
    switch (c.status) {
        case VisitStatuses.OPEN:
            return c.closes_at ? `Open · closes ${c.closes_at}` : 'Open during the visit';
        case VisitStatuses.CLOSES_DURING:
            return `Closes ${c.closes_at} · you'd have ${c.minutes_available} min`;
        case VisitStatuses.NOT_OPEN_YET:
            return `Opens ${c.opens_at} · ${c.wait_minutes} min wait`;
        case VisitStatuses.CLOSED:
            return 'Closed when you arrive';
        default:
            return null;
    }
}

/**
 * Arrival / leave times per stop (in the place's local time) and opening-hours checks (§3.8),
 * plus the "Fix" search: stop order permutations, departure shifts, then stop removal.
 */
@Injectable()
export class ScheduleService {
    private readonly logger = new Logger(ScheduleService.name);

    constructor(
        private readonly routes: GoogleRoutesService,
        private readonly timezone: TimezoneService,
        private readonly sources: PlaceSourcesService,
        private readonly prisma: PrismaService,
    ) {}

    resolveDeparture(raw?: string | Date | null): Date {
        const d = raw ? new Date(raw) : new Date();
        if (isNaN(d.getTime())) throw new BadRequestException('Invalid departure time');
        const max = Date.now() + Limits.routes.maxDepartureDaysAhead * 86_400_000;
        if (d.getTime() > max) throw new BadRequestException(`Departure can be at most ${Limits.routes.maxDepartureDaysAhead} days ahead`);
        // "Leave now" semantics for times in the past.
        return d.getTime() < Date.now() - 5 * 60_000 ? new Date() : d;
    }

    /** Fills default visit durations and categories from stored places. */
    async normalizeStops(stops: ScheduleStop[]): Promise<(ScheduleStop & { visit_minutes: number })[]> {
        const ids = stops.map((s) => s.place_id).filter(Boolean) as string[];
        const places = ids.length ? await this.prisma.place.findMany({ where: { id: { in: ids } }, select: { id: true, primary_category: true, google_place_id: true } }) : [];
        const byId = new Map(places.map((p) => [p.id, p]));
        return stops.map((s) => {
            const p = s.place_id ? byId.get(s.place_id) : undefined;
            const category = (s.category ?? p?.primary_category ?? 'OTHER') as PlaceCategory;
            return {
                ...s,
                category,
                google_place_id: s.google_place_id ?? p?.google_place_id ?? undefined,
                visit_minutes: Math.min(360, Math.max(5, s.visit_minutes ?? (s.is_break ? 30 : defaultVisitMinutes(category)))),
            };
        });
    }

    async hoursForStops(stops: ScheduleStop[], lang = 'en'): Promise<Map<string, CachedHours>> {
        const ids = stops.map((s) => s.place_id).filter(Boolean) as string[];
        if (!ids.length) return new Map();
        const places = await this.prisma.place.findMany({ where: { id: { in: ids } }, select: { id: true, google_place_id: true } });
        return this.sources.hoursFor(places, lang);
    }

    /** Local UTC offset for the trip: from place hours if known, else the Time Zone API. */
    async offsetFor(origin: ScheduleWaypoint, hours: Map<string, CachedHours>, at: Date): Promise<number> {
        for (const h of hours.values()) if (h.utc_offset_minutes != null) return h.utc_offset_minutes;
        return (await this.timezone.offsetMinutes(origin, at).catch(() => null)) ?? 0;
    }

    /** Leg durations (seconds) for origin → stops → destination from the Routes API. */
    async legs(input: ScheduleInput, departure: Date): Promise<{ legs: number[]; polyline: string; distance_m: number }> {
        const [route] = await this.routes.computeRoutes({
            origin: input.origin,
            destination: input.destination,
            intermediates: input.stops,
            mode: input.mode,
            departureTime: departure,
            language: input.lang,
        });
        if (!route) throw new BadRequestException({ message: 'No route found between these points', code: 'route_not_found' });
        const legs = route.legs.map((l) => l.duration_s);
        while (legs.length < input.stops.length + 1) legs.push(0);
        return { legs, polyline: route.encoded_polyline, distance_m: route.distance_m };
    }

    /** Pure timing evaluation given leg durations. */
    evaluate(stops: (ScheduleStop & { visit_minutes: number })[], legsS: number[], departure: Date, hours: Map<string, CachedHours>, offset: number): ScheduleResult {
        let t = departure.getTime();
        let travel = 0;
        let issues = 0;
        const out: ScheduledStop[] = stops.map((s, i) => {
            const leg = legsS[i] ?? 0;
            travel += leg;
            t += leg * 1000;
            const arrival = new Date(t);
            const leave = new Date(t + s.visit_minutes * 60_000);
            t = leave.getTime();
            const h = s.place_id ? hours.get(s.place_id) : undefined;
            const placeOffset = h?.utc_offset_minutes ?? offset;
            const check = s.is_break && !h?.hours ? { status: VisitStatuses.UNKNOWN } : checkVisit(h?.hours, arrival, leave, placeOffset);
            const issue = ISSUE_STATUSES.has(check.status);
            if (issue) issues++;
            return {
                ...s,
                index: i,
                arrival_at: arrival.toISOString(),
                leave_at: leave.toISOString(),
                arrival_local: localHHmm(toLocalMs(arrival, placeOffset)),
                leave_local: localHHmm(toLocalMs(leave, placeOffset)),
                travel_from_previous_s: leg,
                check,
                issue,
                message: visitMessage(check),
            };
        });
        const last = legsS[stops.length] ?? 0;
        travel += last;
        t += last * 1000;
        const end = new Date(t);
        return {
            departure_at: departure.toISOString(),
            end_at: end.toISOString(),
            end_local: localHHmm(toLocalMs(end, offset)),
            total_s: Math.round((t - departure.getTime()) / 1000),
            travel_s: travel,
            utc_offset_minutes: offset,
            issues,
            stops: out,
            legs_s: legsS,
        };
    }

    async schedule(input: ScheduleInput) {
        const departure = this.resolveDeparture(input.departure_at);
        const stops = await this.normalizeStops(input.stops);
        const [hours, legs] = await Promise.all([this.hoursForStops(stops, input.lang), this.legs({ ...input, stops }, departure)]);
        const offset = await this.offsetFor(input.origin, hours, departure);
        return { ...this.evaluate(stops, legs.legs, departure, hours, offset), encoded_polyline: legs.polyline, distance_m: legs.distance_m };
    }

    /**
     * Suggests a fix, in order of preference: a new stop order (all permutations, ≤ 5 stops), a
     * different departure time, or removing the problematic stop. Travel times come from one route
     * matrix call; the client applies the proposal and re-computes the route.
     */
    async fix(input: ScheduleInput) {
        const departure = this.resolveDeparture(input.departure_at);
        const stops = await this.normalizeStops(input.stops);
        if (!stops.length) return { type: 'none' as const, reason: 'No stops to fix' };
        const hours = await this.hoursForStops(stops, input.lang);
        const offset = await this.offsetFor(input.origin, hours, departure);

        // Matrix over [origin, ...stops, destination].
        const points = [input.origin, ...stops, input.destination];
        const matrix = await this.routes.computeMatrix({ points, mode: input.mode, departureTime: departure });
        const dur = (a: number, b: number) => {
            if (a === b) return 0;
            const e = matrix.find((m) => m.origin_index === a && m.destination_index === b);
            return e?.duration_s ?? Number.POSITIVE_INFINITY;
        };
        const dest = points.length - 1;
        const legsFor = (order: number[]) => {
            const seq = [0, ...order.map((i) => i + 1), dest];
            return seq.slice(1).map((p, k) => dur(seq[k], p));
        };
        const score = (order: number[], dep: Date) => {
            const legs = legsFor(order);
            if (legs.some((l) => !isFinite(l))) return null;
            return this.evaluate(
                order.map((i) => stops[i]),
                legs,
                dep,
                hours,
                offset,
            );
        };

        const identity = stops.map((_, i) => i);
        const before = score(identity, departure);
        if (!before) return { type: 'none' as const, reason: 'Travel times unavailable' };
        if (before.issues === 0) return { type: 'none' as const, reason: 'No timing issues', before: this.brief(before) };

        // 1. Reorder (stops only; origin/destination fixed).
        let best: { order: number[]; res: ScheduleResult } | null = null;
        if (stops.length <= Limits.routes.maxStops) {
            for (const order of permutations(identity)) {
                const res = score(order, departure);
                if (!res) continue;
                if (!best || res.issues < best.res.issues || (res.issues === best.res.issues && res.total_s < best.res.total_s)) best = { order, res };
            }
        }
        if (best && best.res.issues === 0 && best.order.some((v, i) => v !== i)) {
            return this.proposal(
                'reorder',
                before,
                best.res,
                best.order.map((i) => stops[i]),
                departure,
            );
        }

        // 2. Departure shift (original order first, then the best order).
        const shifts = [-30, 30, -60, 60, 90, -90, 120, -120, 150, 180, 240];
        const maxDep = Date.now() + Limits.routes.maxDepartureDaysAhead * 86_400_000;
        for (const order of [identity, ...(best ? [best.order] : [])]) {
            for (const m of shifts) {
                const dep = new Date(departure.getTime() + m * 60_000);
                if (dep.getTime() < Date.now() - 60_000 || dep.getTime() > maxDep) continue;
                const res = score(order, dep);
                if (res && res.issues === 0)
                    return this.proposal(
                        'depart',
                        before,
                        res,
                        order.map((i) => stops[i]),
                        dep,
                        m,
                    );
            }
        }

        // 3. Remove the problematic stop(s), keeping the best order.
        const baseOrder = best?.order ?? identity;
        const baseRes = best?.res ?? before;
        const problematic = baseRes.stops.filter((s) => s.issue).map((s) => baseOrder[s.index]);
        const remaining = baseOrder.filter((i) => !problematic.includes(i));
        const res = score(remaining, departure);
        if (res) {
            return {
                ...this.proposal(
                    'remove',
                    before,
                    res,
                    remaining.map((i) => stops[i]),
                    departure,
                ),
                removed: problematic.map((i) => ({ label: stops[i].label, place_id: stops[i].place_id })),
            };
        }
        return { type: 'none' as const, reason: 'No better schedule found', before: this.brief(before) };
    }

    private brief(r: ScheduleResult) {
        return { issues: r.issues, total_s: r.total_s, end_at: r.end_at, end_local: r.end_local };
    }

    private proposal(type: 'reorder' | 'depart' | 'remove', before: ScheduleResult, after: ScheduleResult, stops: ScheduleStop[], departure: Date, shiftMinutes?: number) {
        const label =
            type === 'reorder'
                ? 'Visit the stops in a different order'
                : type === 'depart'
                  ? `Leave ${Math.abs(shiftMinutes!)} min ${shiftMinutes! < 0 ? 'earlier' : 'later'}`
                  : 'Skip the stop that will be closed';
        return { type, label, departure_at: departure.toISOString(), stops, before: this.brief(before), after: { ...this.brief(after), schedule: after } };
    }
}

function* permutations(arr: number[]): Generator<number[]> {
    if (arr.length <= 1) {
        yield arr;
        return;
    }
    for (let i = 0; i < arr.length; i++) {
        const rest = [...arr.slice(0, i), ...arr.slice(i + 1)];
        for (const p of permutations(rest)) yield [arr[i], ...p];
    }
}
