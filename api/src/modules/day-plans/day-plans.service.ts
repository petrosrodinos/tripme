import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
// eslint-disable-next-line @typescript-eslint/no-require-imports -- CommonJS module; esModuleInterop is off
import SunCalc = require('suncalc');
import { z } from 'zod';
import type { PlaceCategory } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { UsageService } from '@/core/observability/usage.service';
import { UsageMetrics } from '@/core/observability/observability.constants';
import { AiService } from '@/integrations/ai/ai.service';
import { GoogleRoutesService } from '@/integrations/google/routes/google-routes.service';
import { TimezoneService } from '@/integrations/timezone/timezone.service';
import type { WeatherForecast } from '@/integrations/weather/interfaces/weather.interfaces';
import { CATEGORIES, defaultVisitMinutes, isIndoor, SIGHT_CATEGORY_IDS } from '@/shared/config/categories/categories.config';
import { ErrorCodes } from '@/shared/config/error-codes';
import { Limits } from '@/shared/config/limits/limits.config';
import { normalizeLanguage, languageName } from '@/shared/config/languages/languages.config';
import { haversineMeters, type LatLng } from '@/shared/utils/geo/geo.utils';
import { localHHmm, toLocalMs } from '@/shared/utils/time/opening-hours.utils';
import { truncate } from '@/shared/utils/text/text-similarity.utils';
import { NearbyService } from '@/modules/places/services/nearby.service';
import { PlaceSourcesService } from '@/modules/places/services/place-sources.service';
import { PhotoUrlService } from '@/modules/places/services/photo-url.service';
import type { CachedHours } from '@/modules/places/services/place-store.service';
import { ListsService } from '@/modules/lists/lists.service';
import { ScheduleService, type ScheduleResult, type ScheduleStop } from '@/modules/routes/services/schedule.service';
import { WeatherService } from '@/modules/weather/weather.service';
import type { AlternativeStopDto, DayPlanDto, Pace } from './dto/day-plan.dto';

export type PlanProgress = { step: 'finding_places' | 'checking_hours' | 'planning' | 'routing' | 'repairing'; message: string };

interface Candidate {
    id: string;
    name: string;
    category: PlaceCategory;
    lat: number;
    lng: number;
    rating: number | null;
    rating_count: number | null;
    notability: number;
    description: string | null;
    thumbnail_url: string | null;
    google_place_id: string | null;
}

const PlanSchema = z.object({
    title: z.string().max(80),
    stops: z
        .array(
            z.object({
                place_id: z.string(),
                visit_minutes: z.number().int().min(5).max(360),
                why: z.string().max(200),
                is_break: z.boolean(),
            }),
        )
        .min(1)
        .max(Limits.routes.maxDayPlanStops),
});
type AiPlan = z.infer<typeof PlanSchema>;

const AlternativeSchema = z.object({ place_id: z.string().nullable(), visit_minutes: z.number().int().min(5).max(360), why: z.string().max(200) });

const PACE: Record<Pace, { stopsPerHour: number; visitFactor: number; label: string }> = {
    RELAXED: { stopsPerHour: 0.7, visitFactor: 1.2, label: 'relaxed (fewer stops, longer visits, time to sit)' },
    NORMAL: { stopsPerHour: 1.1, visitFactor: 1, label: 'normal' },
    PACKED: { stopsPerHour: 1.6, visitFactor: 0.8, label: 'packed (see as much as possible)' },
};

class TooFewCandidatesError extends Error {
    constructor(
        message: string,
        readonly suggestions: string[],
    ) {
        super(message);
    }
}

/**
 * AI day planner (§3.9): candidates → weather & sun → AI selection (structured, candidates only) →
 * legs + opening-hours check → one AI repair pass → drop remaining conflicts → fit the window ±15 min.
 */
@Injectable()
export class DayPlansService {
    private readonly logger = new Logger(DayPlansService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly ai: AiService,
        private readonly nearby: NearbyService,
        private readonly sources: PlaceSourcesService,
        private readonly lists: ListsService,
        private readonly schedule: ScheduleService,
        private readonly routes: GoogleRoutesService,
        private readonly timezone: TimezoneService,
        private readonly weather: WeatherService,
        private readonly photoUrls: PhotoUrlService,
        private readonly usage: UsageService,
    ) {}

    assertAvailable() {
        if (!this.ai.isAvailable()) throw new ServiceUnavailableException({ message: 'The day planner is unavailable right now', code: ErrorCodes.Conversations.AI_UNAVAILABLE });
    }

    async *generate(userId: string, dto: DayPlanDto, signal: AbortSignal): AsyncGenerator<{ event: string; data: unknown }> {
        const language = normalizeLanguage(dto.lang);
        const pace = dto.pace ?? 'NORMAL';
        const end = dto.end_mode === 'place' ? dto.end : dto.end_mode === 'same' ? dto.start : undefined;
        if (dto.end_mode === 'place' && !dto.end) throw new BadRequestException('Choose an end place');

        // Window in the start location's local time.
        const offset = (await this.timezone.offsetMinutes(dto.start, new Date(`${dto.date}T12:00:00Z`)).catch(() => null)) ?? 0;
        const windowStart = localToUtc(dto.date, dto.start_time, offset);
        let windowEnd: Date;
        if (dto.end_time) {
            windowEnd = localToUtc(dto.date, dto.end_time, offset);
            if (windowEnd <= windowStart) windowEnd = new Date(windowEnd.getTime() + 86_400_000);
        } else {
            windowEnd = new Date(windowStart.getTime() + (dto.duration_hours ?? 4) * 3600_000);
        }
        const hours = (windowEnd.getTime() - windowStart.getTime()) / 3600_000;
        if (hours < 1 || hours > 12) throw new BadRequestException('The plan must be between 1 and 12 hours long');
        if (windowEnd.getTime() < Date.now()) throw new BadRequestException('That time is already over — pick a later start');
        if (windowStart.getTime() > Date.now() + Limits.routes.maxDepartureDaysAhead * 86_400_000) throw new BadRequestException('Plans can be made up to 7 days ahead');
        const departure = windowStart.getTime() < Date.now() ? new Date() : windowStart;

        try {
            // 1. Candidates
            yield { event: 'progress', data: { step: 'finding_places', message: 'Finding places…' } satisfies PlanProgress };
            const categories = (dto.categories?.length ? dto.categories : SIGHT_CATEGORY_IDS) as PlaceCategory[];
            const { sights, food } = await this.candidates(userId, dto, categories, hours, language, end);
            if (sights.length < Limits.dayPlan.minCandidates) {
                throw new TooFewCandidatesError(
                    dto.list_id
                        ? `This list has only ${sights.length} place${sights.length === 1 ? '' : 's'} we can plan with.`
                        : `We found only ${sights.length} matching place${sights.length === 1 ? '' : 's'} nearby.`,
                    dto.list_id
                        ? ['Add more places to the list', 'Plan from your location instead']
                        : ['Choose more categories', 'Pick a longer time or a different travel mode for a wider area', 'Start from a more central place'],
                );
            }
            if (signal.aborted) return;

            // 2. Weather, sun and hours
            yield { event: 'progress', data: { step: 'checking_hours', message: 'Checking hours and weather…' } satisfies PlanProgress };
            const all = [...sights, ...food];
            const [hoursMap, forecast] = await Promise.all([
                this.sources.hoursFor(
                    all.map((c) => ({ id: c.id, google_place_id: c.google_place_id })),
                    language,
                ),
                this.weather.forecast(dto.start).catch(() => null),
            ]);
            const sun = SunCalc.getTimes(new Date(windowStart.getTime() + 6 * 3600_000), dto.start.lat, dto.start.lng);
            const rainy = forecast ? this.rainyHours(forecast, windowStart, windowEnd) : [];
            if (signal.aborted) return;

            // 3. AI selection
            yield { event: 'progress', data: { step: 'planning', message: 'Planning the route…' } satisfies PlanProgress };
            const ctx = { dto, pace, hours, windowStart, windowEnd, offset, sun, rainy, forecast, language };
            let plan = await this.askAi(ctx, sights, food, hoursMap, null, signal);
            let stops = this.toStops(plan, all);
            if (!stops.length) throw new Error('The AI returned no usable stops');

            // 4. Legs + hours check, one repair pass, then drop conflicts and fit the window
            yield { event: 'progress', data: { step: 'routing', message: 'Checking the timing…' } satisfies PlanProgress };
            let result = await this.evaluate(dto, end, stops, departure, hoursMap, offset);
            let repaired = false;
            if (result.schedule.issues > 0 && !signal.aborted) {
                yield { event: 'progress', data: { step: 'repairing', message: 'Fixing opening-hours conflicts…' } satisfies PlanProgress };
                const issues = result.schedule.stops.filter((s) => s.issue).map((s) => `${s.label}: arrival ${s.arrival_local}, ${s.message}`);
                try {
                    plan = await this.askAi(ctx, sights, food, hoursMap, { previous: plan, issues }, signal);
                    const repairedStops = this.toStops(plan, all);
                    if (repairedStops.length) {
                        stops = repairedStops;
                        result = await this.evaluate(dto, end, stops, departure, hoursMap, offset);
                        repaired = true;
                    }
                } catch (e) {
                    this.logger.warn(`Day plan repair pass failed: ${(e as Error).message}`);
                }
            }
            const notes: string[] = [];
            if (result.schedule.issues > 0) {
                const dropped = result.schedule.stops.filter((s) => s.issue);
                stops = stops.filter((s) => !dropped.some((d) => d.place_id === s.place_id));
                if (dropped.length) notes.push(`Removed ${dropped.map((d) => d.label).join(', ')} — closed at the planned time.`);
                if (stops.length) result = await this.evaluate(dto, end, stops, departure, hoursMap, offset);
            }
            // Fit the window (±15 min): shorten or drop when over, add places or lengthen visits when under.
            if (stops.length) {
                const fitted = await this.fitWindow({ dto, end, departure, hoursMap, offset, windowEnd, rainy: rainy.length > 0, forecast, signal }, stops, result, sights, notes);
                stops = fitted.stops;
                result = fitted.result;
            }
            if (!stops.length) throw new TooFewCandidatesError('No places fit your time window and opening hours.', ['Try a different start time', 'Choose more categories']);

            // Accessibility: drop stops Google explicitly marks as not wheelchair accessible.
            if (dto.wheelchair_only) {
                const checks = await Promise.all(
                    stops.map(async (s) => {
                        if (!s.place_id || s.is_break) return true;
                        const place = await this.prisma.place.findUnique({ where: { id: s.place_id } });
                        if (!place) return true;
                        const b = await this.sources.ensure(place, language).catch(() => null);
                        return b?.google?.data.wheelchair_accessible_entrance !== false;
                    }),
                );
                const before = stops.length;
                stops = stops.filter((_, i) => checks[i]);
                if (stops.length !== before) {
                    notes.push('Removed places without a wheelchair-accessible entrance.');
                    if (stops.length) result = await this.evaluate(dto, end, stops, departure, hoursMap, offset);
                }
            }

            const planOut = this.present(dto, plan.title, stops, result, all, forecast, sun, offset, windowStart, windowEnd, notes, rainy.length > 0);
            this.usage.increment(UsageMetrics.DAY_PLAN, repaired ? 'repaired' : 'success');
            yield { event: 'plan', data: planOut };
        } catch (e) {
            if (e instanceof TooFewCandidatesError) {
                this.usage.increment(UsageMetrics.DAY_PLAN, 'too_few');
                yield { event: 'too_few', data: { message: e.message, suggestions: e.suggestions } };
                return;
            }
            if (signal.aborted) return;
            this.usage.increment(UsageMetrics.DAY_PLAN, 'failed');
            throw e;
        }
    }

    /** "Suggest another" for one stop: similar category and duration, near the neighbours. */
    async alternative(userId: string, dto: AlternativeStopDto) {
        const language = normalizeLanguage(dto.lang);
        const current = dto.stops[dto.index];
        if (!current) throw new BadRequestException('Unknown stop');
        const exclude = new Set([...(dto.exclude ?? []), ...(dto.stops.map((s) => s.place_id).filter(Boolean) as string[])]);
        const category = (current.category ?? 'LANDMARK') as PlaceCategory;
        const radius = dto.mode === 'WALK' ? 1000 : dto.mode === 'BICYCLE' ? 2000 : 5000;
        const categories = current.is_break ? (['FOOD'] as PlaceCategory[]) : SIGHT_CATEGORY_IDS;
        const res = await this.nearby.nearby({ center: { lat: current.lat, lng: current.lng }, radiusM: radius, categories, sort: 'recommended', language, limit: 40, prewarm: false });
        const options = res.data.filter((p) => !exclude.has(p.id));
        if (!options.length) return { stop: null, message: 'No other places nearby' };
        const sameCategory = options.filter((o) => o.category === category);
        const pool = (sameCategory.length >= 3 ? sameCategory : options).slice(0, 15);
        let pick = pool[0];
        let why = `Similar ${CATEGORIES[category as keyof typeof CATEGORIES]?.label.toLowerCase() ?? 'place'} nearby`;
        let visit = current.visit_minutes ?? defaultVisitMinutes(pick.category);
        if (this.ai.isAvailable()) {
            try {
                const { object } = await this.ai.generateObject({
                    model: this.ai.models.planner,
                    sku: 'day_plan_alternative',
                    schema: AlternativeSchema,
                    system: 'Pick one replacement stop for a day plan from the candidate list only (by id). Prefer a similar kind of place and visit length. Write the "why" as one short sentence in the requested language.',
                    prompt: `Language: ${languageName(language)}\nReplacing: ${current.label} (${category}, ${current.visit_minutes ?? '?'} min)\nCandidates:\n${pool.map((p) => `id=${p.id} | ${p.name} | ${p.category} | ${p.distance_m} m away${p.rating ? ` | rating ${p.rating}` : ''}${p.description ? ` | ${p.description}` : ''}`).join('\n')}`,
                    maxOutputTokens: 200,
                    timeoutMs: 10000,
                });
                const chosen = pool.find((p) => p.id === object.place_id);
                if (chosen) {
                    pick = chosen;
                    why = object.why;
                    visit = object.visit_minutes;
                }
            } catch (e) {
                this.logger.warn(`Alternative stop AI failed, using best-ranked option: ${(e as Error).message}`);
            }
        }
        return {
            stop: {
                label: pick.name,
                lat: pick.lat,
                lng: pick.lng,
                place_id: pick.id,
                google_place_id: pick.google_place_id ?? undefined,
                category: pick.category,
                visit_minutes: Math.min(360, Math.max(5, visit)),
                why,
                is_break: !!current.is_break,
                thumbnail_url: pick.thumbnail_url,
            },
        };
    }

    private async candidates(userId: string, dto: DayPlanDto, categories: PlaceCategory[], hours: number, language: string, end?: LatLng) {
        const radius = this.radiusFor(dto.mode, hours);
        let sights: Candidate[];
        if (dto.list_id) {
            const list = await this.lists.resolve(userId, dto.list_id);
            const items = await this.prisma.placeListItem.findMany({ where: { list_uuid: list.id }, include: { place: true } });
            const summaries = await this.prisma.placeSummary.findMany({
                where: { place_uuid: { in: items.map((i) => i.place_uuid) }, language, length: 'SHORT', status: 'READY' },
                select: { place_uuid: true, content: true },
            });
            const sum = new Map(summaries.map((s) => [s.place_uuid, s.content]));
            sights = items
                .filter((i) => i.place.primary_category !== 'FOOD')
                .map((i) => ({
                    id: i.place.id,
                    name: i.place.name,
                    category: i.place.primary_category,
                    lat: i.place.lat,
                    lng: i.place.lng,
                    rating: i.place.rating,
                    rating_count: i.place.rating_count,
                    notability: i.place.notability_score,
                    description: sum.get(i.place.id) ? truncate(sum.get(i.place.id)!, 160) : null,
                    thumbnail_url: this.photoUrls.snapshotToUrl(i.place.id, i.snapshot_thumbnail_url, 200),
                    google_place_id: i.place.google_place_id,
                }))
                .sort((a, b) => haversineMeters(dto.start, a) - haversineMeters(dto.start, b))
                .slice(0, Limits.dayPlan.maxCandidates);
        } else {
            const around = async (center: LatLng, r: number) =>
                (await this.nearby.nearby({ center, radiusM: r, categories, sort: 'recommended', language, limit: Limits.dayPlan.maxCandidates, prewarm: false })).data;
            const lists = await Promise.all([around(dto.start, radius), ...(end && haversineMeters(dto.start, end) > 1500 ? [around(end, Math.max(500, radius / 2))] : [])]);
            const seen = new Set<string>();
            sights = lists
                .flat()
                .filter((p) => !seen.has(p.id) && seen.add(p.id))
                .slice(0, Limits.dayPlan.maxCandidates)
                .map((p) => ({
                    id: p.id,
                    name: p.name,
                    category: p.category,
                    lat: p.lat,
                    lng: p.lng,
                    rating: p.rating,
                    rating_count: p.rating_count,
                    notability: p.notability,
                    description: p.description,
                    thumbnail_url: p.thumbnail_url,
                    google_place_id: p.google_place_id,
                }));
        }
        let food: Candidate[] = [];
        if (dto.coffee_break || dto.lunch_break) {
            const r = await this.nearby.nearby({ center: dto.start, radiusM: Math.min(radius, 2000), categories: ['FOOD'], sort: 'top_rated', language, limit: 15, prewarm: false }).catch(() => null);
            food = (r?.data ?? []).map((p) => ({
                id: p.id,
                name: p.name,
                category: p.category,
                lat: p.lat,
                lng: p.lng,
                rating: p.rating,
                rating_count: p.rating_count,
                notability: p.notability,
                description: null,
                thumbnail_url: p.thumbnail_url,
                google_place_id: p.google_place_id,
            }));
        }
        return { sights, food };
    }

    private radiusFor(mode: string, hours: number): number {
        const r = mode === 'WALK' ? (hours <= 3 ? 1000 : hours <= 6 ? 2000 : 5000) : mode === 'BICYCLE' ? 5000 : 10000;
        return r;
    }

    private rainyHours(f: WeatherForecast, from: Date, to: Date) {
        return f.hourly.filter((h) => {
            const t = new Date(h.time).getTime();
            return t >= from.getTime() && t <= to.getTime() && (h.precipitation_probability ?? 0) >= 60;
        });
    }

    private async askAi(
        ctx: {
            dto: DayPlanDto;
            pace: Pace;
            hours: number;
            windowStart: Date;
            windowEnd: Date;
            offset: number;
            sun: ReturnType<typeof SunCalc.getTimes>;
            rainy: { time: string }[];
            forecast: WeatherForecast | null;
            language: string;
        },
        sights: Candidate[],
        food: Candidate[],
        hoursMap: Map<string, CachedHours>,
        repair: { previous: AiPlan; issues: string[] } | null,
        signal: AbortSignal,
    ): Promise<AiPlan> {
        const { dto, pace, hours, windowStart, windowEnd, offset, sun, rainy, forecast, language } = ctx;
        const local = (d: Date) => localHHmm(toLocalMs(d, offset));
        const targetStops = Math.max(2, Math.min(Limits.routes.maxDayPlanStops, Math.round(hours * PACE[pace].stopsPerHour)));
        const dayName = new Date(`${dto.date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
        const hoursLine = (id: string) => {
            const h = hoursMap.get(id)?.hours;
            const line = h?.weekday_text?.find((t) => t.startsWith(dayName));
            return line ? line.replace(`${dayName}: `, '') : 'hours unknown';
        };
        const describe = (c: Candidate) =>
            `id=${c.id} | ${c.name} | ${CATEGORIES[c.category as keyof typeof CATEGORIES]?.label ?? c.category}${isIndoor(c.category) ? ' (indoor)' : ''} | ${(haversineMeters(dto.start, c) / 1000).toFixed(1)} km from start | ${hoursLine(c.id)}${c.rating ? ` | ★${c.rating} (${c.rating_count})` : ''}${c.description ? ` | ${truncate(c.description, 140)}` : ''}`;
        const weatherLines = forecast
            ? forecast.hourly
                  .filter((h) => {
                      const t = new Date(h.time).getTime();
                      return t >= windowStart.getTime() - 3600_000 && t <= windowEnd.getTime();
                  })
                  .map((h) => `${local(new Date(h.time))} ${Math.round(h.temperature_c)}°C rain ${h.precipitation_probability ?? '?'}%`)
                  .join('; ')
            : 'forecast not available for that date';

        const system = [
            'You plan a realistic day of sightseeing as an ordered list of stops. Output JSON only via the schema.',
            '- Choose stops ONLY from the candidate ids given. Never invent places.',
            `- Aim for about ${targetStops} stops (pace: ${PACE[pace].label}). Visit minutes: typical durations (museum ~90, historic site ~60, park ~45, landmark/church ~20, viewpoint ~15) × ${PACE[pace].visitFactor}.`,
            '- Order stops to minimise travel (geographically sensible), starting near the start point' + (dto.end_mode === 'anywhere' ? '.' : ' and ending near the end point.'),
            '- Respect opening hours: plan each visit while the place is open on that day. Places with unknown hours are fine.',
            '- Everything (travel + visits) must fit between the start and end time.',
            dto.coffee_break ? '- Include one coffee break (is_break=true, 20–30 min) at a Food & drink candidate mid-morning or mid-afternoon.' : '',
            dto.lunch_break ? '- Include one lunch break (is_break=true, 45–75 min) at a Food & drink candidate around 12:30–14:00.' : '',
            !dto.coffee_break && !dto.lunch_break ? '- Do not include breaks.' : '',
            rainy.length && dto.prefer_indoor_if_rain !== false ? '- Rain is likely during some hours: put indoor places during rainy hours.' : '',
            `- Viewpoints are best near golden hour (from ${local(sun.goldenHour)}; sunset ${local(sun.sunset)}).`,
            dto.free_only
                ? '- The traveller wants free entry only: prefer places that are typically free to visit (parks, viewpoints, squares, churches, landmarks seen from outside); avoid paid museums and attractions.'
                : '',
            dto.wheelchair_only ? '- The traveller needs wheelchair access: avoid places that are obviously not accessible (hilltop ruins, towers with stairs).' : '',
            `- "why" is one short sentence (≤ 18 words) in ${languageName(language)} on why this stop fits. "title" is a short plan title in ${languageName(language)}.`,
        ]
            .filter(Boolean)
            .join('\n');
        const prompt = [
            `Date: ${dto.date} (${dayName}). Start ${dto.start_time} at "${dto.start.label}". End by ${local(windowEnd)}${dto.end_mode === 'anywhere' ? ' anywhere' : ` at "${(dto.end_mode === 'same' ? dto.start : dto.end)!.label}"`}. Travel mode: ${dto.mode.toLowerCase()}.`,
            dto.interests ? `Traveller's interests: ${dto.interests}` : '',
            `Weather: ${weatherLines}`,
            `Sight candidates:\n${sights.map(describe).join('\n')}`,
            food.length ? `Food & drink candidates (breaks only):\n${food.map(describe).join('\n')}` : '',
            repair
                ? `Your previous plan had opening-hours problems:\n${repair.issues.join('\n')}\nPrevious plan: ${repair.previous.stops.map((s) => `${s.place_id} (${s.visit_minutes} min)`).join(' → ')}\nReturn a corrected plan that avoids these problems (reorder, shorten, or swap stops).`
                : '',
        ]
            .filter(Boolean)
            .join('\n\n');
        const { object } = await this.ai.generateObject({
            model: this.ai.models.planner,
            sku: repair ? 'day_plan_repair' : 'day_plan',
            schema: PlanSchema,
            system,
            prompt,
            maxOutputTokens: 1500,
            signal,
            timeoutMs: 30000,
        });
        return object;
    }

    /** Validates AI output against candidates (unknown ids are rejected server-side). */
    /**
     * Make the plan end within ±15 min of the window end (§3.9). Over: shorten long visits first, then
     * leave out the least notable stops. Under: insert more open candidates near the route, then
     * lengthen visits. Every change is re-checked against legs and opening hours.
     */
    private async fitWindow(
        ctx: {
            dto: DayPlanDto;
            end: (LatLng & { label?: string }) | undefined;
            departure: Date;
            hoursMap: Map<string, CachedHours>;
            offset: number;
            windowEnd: Date;
            rainy: boolean;
            forecast: WeatherForecast | null;
            signal: AbortSignal;
        },
        stops: (ScheduleStop & { visit_minutes: number; notability: number })[],
        result: Awaited<ReturnType<DayPlansService['evaluate']>>,
        sights: Candidate[],
        notes: string[],
    ) {
        type Stop = (typeof stops)[number];
        const tol = Limits.dayPlan.windowToleranceMin * 60_000;
        const target = ctx.windowEnd.getTime();
        const endAt = (r: typeof result) => new Date(r.schedule.end_at).getTime();
        const minVisit = (st: Stop) => Math.max(15, Math.round(defaultVisitMinutes(st.category as PlaceCategory) * 0.6));
        const tryEval = async (next: Stop[]) => {
            try {
                return await this.evaluate(ctx.dto, ctx.end, next, ctx.departure, ctx.hoursMap, ctx.offset);
            } catch {
                return null;
            }
        };

        // Outdoor stops that arrive in an hour with likely rain (same rule as the stop's rain warning).
        const avoidRain = ctx.rainy && !!ctx.forecast && ctx.dto.prefer_indoor_if_rain !== false;
        const isWet = (st: { is_break?: boolean; category?: string | null; arrival_at: string }) => {
            if (!avoidRain || st.is_break || !st.category || isIndoor(st.category as PlaceCategory)) return false;
            const w = this.weather.hourAt(ctx.forecast!, new Date(st.arrival_at));
            return !!w && (w.precipitation_probability ?? 0) >= 60;
        };
        const wet = (r: typeof result) => r.schedule.stops.filter(isWet).length;

        // Over the window: shorten, then drop.
        for (let guard = 0; endAt(result) > target + tol && stops.length && guard < 6 && !ctx.signal.aborted; guard++) {
            let overMin = Math.ceil((endAt(result) - target) / 60_000);
            const shortened = stops.map((st) => ({ ...st }));
            for (const st of [...shortened].filter((x) => !x.is_break).sort((a, b) => b.visit_minutes - a.visit_minutes)) {
                if (overMin <= 0) break;
                const cut = Math.min(st.visit_minutes - minVisit(st), overMin);
                if (cut > 0) {
                    st.visit_minutes -= cut;
                    overMin -= cut;
                }
            }
            if (overMin <= 0) {
                const r = await tryEval(shortened);
                if (r && r.schedule.issues <= result.schedule.issues) {
                    stops = shortened;
                    result = r;
                    continue;
                }
            }
            if (stops.length <= 1) break;
            const removable = [...stops].filter((x) => !x.is_break).sort((a, b) => a.notability - b.notability)[0] ?? stops[stops.length - 1];
            const next = stops.filter((x) => x !== removable);
            const r = await tryEval(next);
            if (!r) break;
            stops = next;
            result = r;
            notes.push(`Left out ${removable.label} to finish on time.`);
        }

        const tried = new Set<string>(stops.map((x) => x.place_id).filter(Boolean) as string[]);
        // Rain: move outdoor stops out of rainy hours, or swap them for a nearby open indoor place.
        if (avoidRain) {
            const kept = new Set<string>();
            let budget = 30;
            for (let guard = 0; guard < 12 && budget > 0 && !ctx.signal.aborted; guard++) {
                const i = result.schedule.stops.findIndex((st) => isWet(st) && !kept.has(st.place_id ?? st.label));
                if (i < 0 || i >= stops.length) break;
                const victim = stops[i];
                let done = false;
                // Try other positions, nearest first.
                const positions = stops
                    .map((_, j) => j)
                    .filter((j) => j !== i)
                    .sort((a, b) => Math.abs(a - i) - Math.abs(b - i))
                    .slice(0, 4);
                for (const j of positions) {
                    if (budget-- <= 0) break;
                    const moved = stops.filter((_, k) => k !== i);
                    moved.splice(j, 0, victim);
                    const r = await tryEval(moved);
                    if (r && r.schedule.issues <= result.schedule.issues && endAt(r) <= target + tol && wet(r) < wet(result)) {
                        stops = moved;
                        result = r;
                        done = true;
                        break;
                    }
                }
                if (!done) {
                    const indoor = sights
                        .filter((c) => isIndoor(c.category) && !tried.has(c.id))
                        .sort((a, b) => haversineMeters(victim, a) - haversineMeters(victim, b))
                        .slice(0, 5);
                    for (const c of indoor) {
                        if (budget-- <= 0) break;
                        tried.add(c.id);
                        const swap: Stop = {
                            label: c.name,
                            lat: c.lat,
                            lng: c.lng,
                            place_id: c.id,
                            google_place_id: c.google_place_id ?? undefined,
                            category: c.category,
                            visit_minutes: Math.max(15, Math.round(defaultVisitMinutes(c.category) * PACE[ctx.dto.pace ?? 'NORMAL'].visitFactor)),
                            why: 'Indoors while rain is likely.',
                            is_break: false,
                            notability: c.notability,
                        };
                        const next = stops.map((x, k) => (k === i ? swap : x));
                        const r = await tryEval(next);
                        if (r && r.schedule.issues <= result.schedule.issues && endAt(r) <= target + tol && wet(r) < wet(result)) {
                            notes.push(`Swapped ${victim.label} for ${c.name} — rain is likely then.`);
                            stops = next;
                            result = r;
                            done = true;
                            break;
                        }
                    }
                }
                // Otherwise leave it out while indoor alternatives exist; the fill step below adds indoor places.
                if (!done && stops.length > 1 && sights.some((c) => isIndoor(c.category) && !stops.some((x) => x.place_id === c.id))) {
                    if (budget-- > 0) {
                        const next = stops.filter((_, k) => k !== i);
                        const r = await tryEval(next);
                        if (r && r.schedule.issues <= result.schedule.issues && wet(r) < wet(result)) {
                            notes.push(`Left out ${victim.label} — rain is likely then.`);
                            stops = next;
                            result = r;
                            done = true;
                        }
                    }
                }
                if (!done) kept.add(victim.place_id ?? victim.label);
            }
        }

        // Under the window: add nearby open places that fit, best first.
        const speed = ctx.dto.mode === 'DRIVE' ? 7 : ctx.dto.mode === 'BICYCLE' ? 3.5 : 1.1; // m/s, door to door
        const factor = PACE[ctx.dto.pace ?? 'NORMAL'].visitFactor;
        for (let guard = 0; target - endAt(result) > tol && stops.length < Limits.routes.maxDayPlanStops && guard < 10 && !ctx.signal.aborted; guard++) {
            const slackS = (target + tol - endAt(result)) / 1000;
            const points: LatLng[] = [ctx.dto.start, ...stops, ...(ctx.end ? [ctx.end] : [])];
            let best: { c: Candidate; at: number; visit: number; score: number } | null = null;
            for (const c of sights) {
                if (tried.has(c.id)) continue;
                const visit = Math.max(15, Math.round(defaultVisitMinutes(c.category) * factor));
                let bestAt = -1;
                let bestExtra = Infinity;
                // Insert between points[i] and points[i+1]; with no fixed end, appending is also allowed.
                const slots = ctx.end ? points.length - 1 : points.length;
                for (let i = 0; i < slots; i++) {
                    const a = points[i];
                    const b = points[i + 1];
                    const extra = b ? haversineMeters(a, c) + haversineMeters(c, b) - haversineMeters(a, b) : haversineMeters(a, c);
                    if (extra < bestExtra) {
                        bestExtra = extra;
                        bestAt = i;
                    }
                }
                if (bestAt < 0 || (bestExtra * 1.3) / speed + visit * 60 > slackS) continue;
                const rainBonus = ctx.rainy && isIndoor(c.category) ? 1.5 : 1;
                const score = (c.notability * rainBonus) / (1 + bestExtra / 400);
                if (!best || score > best.score) best = { c, at: bestAt, visit, score };
            }
            if (!best) break;
            tried.add(best.c.id);
            const stop: Stop = {
                label: best.c.name,
                lat: best.c.lat,
                lng: best.c.lng,
                place_id: best.c.id,
                google_place_id: best.c.google_place_id ?? undefined,
                category: best.c.category,
                visit_minutes: best.visit,
                why: 'Fits the remaining time nearby.',
                is_break: false,
                notability: best.c.notability,
            };
            const next = [...stops.slice(0, best.at), stop, ...stops.slice(best.at)];
            const r = await tryEval(next);
            if (r && r.schedule.issues <= result.schedule.issues && endAt(r) <= target + tol && wet(r) <= wet(result)) {
                stops = next;
                result = r;
            }
        }

        // Still short: give the extra time to the last stops first (this shifts nothing else).
        for (let k = stops.length - 1, budget = 4; k >= 0 && budget > 0 && target - endAt(result) > tol && !ctx.signal.aborted; k--) {
            const st = stops[k];
            if (st.is_break) continue;
            const cap = Math.min(360, Math.max(st.visit_minutes * 2, Math.round(defaultVisitMinutes(st.category as PlaceCategory) * 1.5)));
            const add = Math.min(cap - st.visit_minutes, Math.floor((target - endAt(result)) / 60_000));
            if (add < 5) continue;
            budget--;
            const next = stops.map((x, i) => (i === k ? { ...x, visit_minutes: x.visit_minutes + add } : x));
            const r = await tryEval(next);
            if (r && r.schedule.issues <= result.schedule.issues && endAt(r) <= target + tol && wet(r) <= wet(result)) {
                stops = next;
                result = r;
            }
        }

        // Still short: lengthen visits (up to +50 % each) to use the remaining time.
        const slackMin = Math.floor((target - endAt(result)) / 60_000);
        if (slackMin > Limits.dayPlan.windowToleranceMin && !ctx.signal.aborted) {
            const visits = stops.filter((x) => !x.is_break);
            const room = visits.reduce((n, x) => n + Math.min(360, Math.round(x.visit_minutes * 1.5)) - x.visit_minutes, 0);
            if (room > 0) {
                const share = Math.min(1, slackMin / room);
                const longer = stops.map((x) =>
                    x.is_break ? { ...x } : { ...x, visit_minutes: x.visit_minutes + Math.floor((Math.min(360, Math.round(x.visit_minutes * 1.5)) - x.visit_minutes) * share) },
                );
                const r = await tryEval(longer);
                if (r && r.schedule.issues <= result.schedule.issues && endAt(r) <= target + tol && wet(r) <= wet(result)) {
                    stops = longer;
                    result = r;
                }
            }
        }
        return { stops, result };
    }

    private toStops(plan: AiPlan, candidates: Candidate[]): (ScheduleStop & { visit_minutes: number; notability: number })[] {
        const byId = new Map(candidates.map((c) => [c.id, c]));
        const seen = new Set<string>();
        const out: (ScheduleStop & { visit_minutes: number; notability: number })[] = [];
        for (const s of plan.stops) {
            const c = byId.get(s.place_id);
            if (!c || seen.has(c.id)) continue;
            seen.add(c.id);
            out.push({
                label: c.name,
                lat: c.lat,
                lng: c.lng,
                place_id: c.id,
                google_place_id: c.google_place_id ?? undefined,
                category: c.category,
                visit_minutes: Math.min(360, Math.max(5, s.visit_minutes)),
                why: s.why,
                is_break: s.is_break && c.category === 'FOOD',
                notability: c.notability,
            });
        }
        return out.slice(0, Limits.routes.maxDayPlanStops);
    }

    private async evaluate(
        dto: DayPlanDto,
        end: (LatLng & { label?: string }) | undefined,
        stops: (ScheduleStop & { visit_minutes: number })[],
        departure: Date,
        hoursMap: Map<string, CachedHours>,
        offset: number,
    ) {
        const anywhere = !end;
        const destination = anywhere ? stops[stops.length - 1] : { ...end!, label: end!.label ?? 'End' };
        const intermediates = anywhere ? stops.slice(0, -1) : stops;
        const [route] = await this.routes.computeRoutes({ origin: dto.start, destination, intermediates, mode: dto.mode, departureTime: departure, language: normalizeLanguage(dto.lang) });
        if (!route) throw new BadRequestException({ message: 'No route found for this plan', code: 'route_not_found' });
        const legs = route.legs.map((l) => l.duration_s);
        if (anywhere) legs.push(0);
        while (legs.length < stops.length + 1) legs.push(0);
        const schedule: ScheduleResult = this.schedule.evaluate(stops, legs, departure, hoursMap, offset);
        return { schedule, route };
    }

    private present(
        dto: DayPlanDto,
        title: string,
        stops: (ScheduleStop & { visit_minutes: number })[],
        result: { schedule: ScheduleResult; route: { encoded_polyline: string; distance_m: number; duration_s: number; legs: { distance_m: number; duration_s: number }[] } },
        candidates: Candidate[],
        forecast: WeatherForecast | null,
        sun: ReturnType<typeof SunCalc.getTimes>,
        offset: number,
        windowStart: Date,
        windowEnd: Date,
        notes: string[],
        rainExpected: boolean,
    ) {
        const byId = new Map(candidates.map((c) => [c.id, c]));
        const local = (d: Date) => localHHmm(toLocalMs(d, offset));
        return {
            title,
            ai_generated: true,
            date: dto.date,
            mode: dto.mode,
            start: dto.start,
            end_mode: dto.end_mode,
            end: dto.end_mode === 'same' ? dto.start : dto.end_mode === 'place' ? dto.end : null,
            window: { start_at: windowStart.toISOString(), end_at: windowEnd.toISOString(), start_local: local(windowStart), end_local: local(windowEnd) },
            schedule: {
                ...result.schedule,
                stops: result.schedule.stops.map((s) => {
                    const w = forecast ? this.weather.hourAt(forecast, new Date(s.arrival_at)) : null;
                    const c = s.place_id ? byId.get(s.place_id) : undefined;
                    return {
                        ...s,
                        thumbnail_url: c?.thumbnail_url ?? null,
                        weather: w ? { temperature_c: w.temperature_c, weather_code: w.weather_code, precipitation_probability: w.precipitation_probability } : null,
                        rain_warning: !!w && (w.precipitation_probability ?? 0) >= 60 && !!s.category && !isIndoor(s.category as PlaceCategory),
                    };
                }),
            },
            legs: result.route.legs,
            encoded_polyline: result.route.encoded_polyline,
            distance_m: result.route.distance_m,
            duration_s: result.schedule.total_s,
            sun: { sunrise: sun.sunrise.toISOString(), sunset: sun.sunset.toISOString(), golden_hour: sun.goldenHour.toISOString(), sunset_local: local(sun.sunset) },
            weather_attribution: forecast?.attribution ?? null,
            rain_expected: rainExpected,
            notes,
            stops_for_save: stops.map(({ ...s }) => {
                delete (s as any).notability;
                return s;
            }),
            plan_input: dto,
        };
    }
}

/** Local date + HH:mm at a UTC offset → UTC instant. */
function localToUtc(date: string, time: string, offsetMinutes: number): Date {
    const [y, m, d] = date.split('-').map(Number);
    const [hh, mm] = time.split(':').map(Number);
    return new Date(Date.UTC(y, m - 1, d, hh, mm) - offsetMinutes * 60_000);
}
