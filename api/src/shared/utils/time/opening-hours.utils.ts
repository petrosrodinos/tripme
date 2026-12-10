/**
 * Opening-hours evaluation (spec §3.8). Works in "local epoch" milliseconds: the UTC timestamp shifted
 * by the place's UTC offset, so Date.UTC getters return local wall-clock values.
 */

export interface HoursPoint {
    day: number; // 0 = Sunday
    hour: number;
    minute: number;
    date?: { year: number; month: number; day: number };
}

export interface HoursPeriod {
    open: HoursPoint;
    close?: HoursPoint | null;
}

export interface NormalizedHours {
    periods: HoursPeriod[];
    /** Date-specific periods for the next ~7 days (includes holidays / special days). */
    current_periods?: HoursPeriod[];
    weekday_text?: string[];
    utc_offset_minutes?: number | null;
}

export const VisitStatuses = {
    OPEN: 'OPEN',
    CLOSES_DURING: 'CLOSES_DURING',
    NOT_OPEN_YET: 'NOT_OPEN_YET',
    CLOSED: 'CLOSED',
    UNKNOWN: 'UNKNOWN',
} as const;
export type VisitStatus = (typeof VisitStatuses)[keyof typeof VisitStatuses];

export interface VisitCheck {
    status: VisitStatus;
    opens_at?: string; // local "HH:mm"
    closes_at?: string;
    minutes_available?: number;
    wait_minutes?: number;
}

const DAY_MS = 86_400_000;
const pad = (n: number) => String(n).padStart(2, '0');

export function toLocalMs(utc: Date, offsetMinutes: number): number {
    return utc.getTime() + offsetMinutes * 60_000;
}

export function localHHmm(localMs: number): string {
    const d = new Date(localMs);
    return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

interface Interval {
    start: number;
    end: number;
}

function intervalsFromWeekly(periods: HoursPeriod[], dayStartLocal: number): Interval[] {
    const weekday = new Date(dayStartLocal).getUTCDay();
    const out: Interval[] = [];
    for (const p of periods) {
        if (!p.open) continue;
        // Always-open: single period opening Sunday 00:00 with no close.
        if (!p.close) {
            out.push({ start: dayStartLocal - DAY_MS, end: dayStartLocal + 2 * DAY_MS });
            continue;
        }
        // Consider periods that start the previous day, today, or tomorrow.
        for (const offsetDays of [-1, 0, 1]) {
            const dayIdx = (weekday + offsetDays + 7) % 7;
            if (p.open.day !== dayIdx) continue;
            const base = dayStartLocal + offsetDays * DAY_MS;
            const start = base + (p.open.hour * 60 + p.open.minute) * 60_000;
            let closeDayDelta = (p.close.day - p.open.day + 7) % 7;
            const closeMinutes = p.close.hour * 60 + p.close.minute;
            if (closeDayDelta === 0 && closeMinutes <= p.open.hour * 60 + p.open.minute) closeDayDelta = 7;
            const end = base + closeDayDelta * DAY_MS + closeMinutes * 60_000;
            out.push({ start, end });
        }
    }
    return out.sort((a, b) => a.start - b.start);
}

function intervalsFromDated(periods: HoursPeriod[], dayStartLocal: number): Interval[] | null {
    const dated = periods.filter((p) => p.open?.date);
    if (!dated.length) return null;
    const dayEnd = dayStartLocal + DAY_MS;
    const covers = dated.some((p) => {
        const d = p.open.date!;
        const s = Date.UTC(d.year, d.month - 1, d.day);
        return s >= dayStartLocal - DAY_MS && s < dayEnd;
    });
    // Google returns ~7 days of current periods; if the target day is outside that window, fall back.
    const anyAfter = dated.some((p) => {
        const d = p.open.date!;
        return Date.UTC(d.year, d.month - 1, d.day) >= dayStartLocal;
    });
    if (!covers && !anyAfter) return null;
    const out: Interval[] = [];
    for (const p of dated) {
        const od = p.open.date!;
        const start = Date.UTC(od.year, od.month - 1, od.day, p.open.hour, p.open.minute);
        let end: number;
        if (p.close?.date) {
            const cd = p.close.date;
            end = Date.UTC(cd.year, cd.month - 1, cd.day, p.close.hour, p.close.minute);
        } else if (p.close) {
            end = start + (((p.close.day - p.open.day + 7) % 7) * 24 * 60 + (p.close.hour * 60 + p.close.minute) - (p.open.hour * 60 + p.open.minute)) * 60_000;
            if (end <= start) end += 7 * DAY_MS;
        } else {
            end = start + 7 * DAY_MS;
        }
        if (end > dayStartLocal - DAY_MS && start < dayEnd + DAY_MS) out.push({ start, end });
    }
    // A covered day with no periods means closed all day (holiday).
    return out.sort((a, b) => a.start - b.start);
}

function intervalsForDay(hours: NormalizedHours, dayStartLocal: number): Interval[] {
    if (hours.current_periods?.length) {
        const dated = intervalsFromDated(hours.current_periods, dayStartLocal);
        if (dated) return dated;
    }
    return intervalsFromWeekly(hours.periods ?? [], dayStartLocal);
}

export function hasHours(hours: NormalizedHours | null | undefined): hours is NormalizedHours {
    return !!hours && ((hours.periods?.length ?? 0) > 0 || (hours.current_periods?.length ?? 0) > 0);
}

/** Checks a visit from `arrival` to `leave` (UTC instants) against the place's hours. */
export function checkVisit(hours: NormalizedHours | null | undefined, arrival: Date, leave: Date, offsetMinutes?: number | null): VisitCheck {
    if (!hasHours(hours)) return { status: VisitStatuses.UNKNOWN };
    const offset = offsetMinutes ?? hours.utc_offset_minutes ?? 0;
    const a = toLocalMs(arrival, offset);
    const l = toLocalMs(leave, offset);
    const dayStart = Math.floor(a / DAY_MS) * DAY_MS;
    const intervals = intervalsForDay(hours, dayStart);

    const current = intervals.find((i) => i.start <= a && a < i.end);
    if (current) {
        // Open around the clock (Google models 24/7 as multi-day periods): no closing time to show.
        if (current.end - current.start >= DAY_MS && l <= current.end) return { status: VisitStatuses.OPEN };
        if (l <= current.end) return { status: VisitStatuses.OPEN, closes_at: localHHmm(current.end) };
        // Contiguous next interval (e.g. split at midnight) counts as open.
        const next = intervals.find((i) => i.start <= current.end && i.end > current.end && i !== current);
        if (next && l <= next.end) return { status: VisitStatuses.OPEN, closes_at: localHHmm(next.end) };
        return {
            status: VisitStatuses.CLOSES_DURING,
            closes_at: localHHmm(current.end),
            minutes_available: Math.max(0, Math.round((current.end - a) / 60_000)),
        };
    }
    const dayEnd = dayStart + DAY_MS;
    const later = intervals.find((i) => i.start > a && i.start < dayEnd);
    if (later) {
        return {
            status: VisitStatuses.NOT_OPEN_YET,
            opens_at: localHHmm(later.start),
            closes_at: localHHmm(later.end),
            wait_minutes: Math.round((later.start - a) / 60_000),
        };
    }
    return { status: VisitStatuses.CLOSED };
}

export interface OpenState {
    open_now: boolean | null;
    closes_at?: string;
    opens_at?: string;
    closes_soon?: boolean;
}

/** "Open now · Closes 18:00" state at an instant. */
export function openStateAt(hours: NormalizedHours | null | undefined, at: Date, offsetMinutes?: number | null): OpenState {
    if (!hasHours(hours)) return { open_now: null };
    const check = checkVisit(hours, at, new Date(at.getTime() + 60_000), offsetMinutes);
    if (check.status === VisitStatuses.OPEN || check.status === VisitStatuses.CLOSES_DURING) {
        const offset = offsetMinutes ?? hours.utc_offset_minutes ?? 0;
        const local = toLocalMs(at, offset);
        const dayStart = Math.floor(local / DAY_MS) * DAY_MS;
        const current = intervalsForDay(hours, dayStart).find((i) => i.start <= local && local < i.end);
        const closesSoon = current ? current.end - local <= 60 * 60_000 : false;
        const alwaysOpen = current ? current.end - current.start >= 2 * DAY_MS : false;
        return { open_now: true, closes_at: alwaysOpen ? undefined : check.closes_at, closes_soon: closesSoon && !alwaysOpen };
    }
    return { open_now: false, opens_at: check.opens_at };
}

/** Normalizes a Google Places (New) opening-hours object. */
export function normalizeGoogleHours(regular: any, current: any, utcOffsetMinutes?: number | null): NormalizedHours | null {
    if (!regular && !current) return null;
    const mapPeriods = (periods: any[] | undefined): HoursPeriod[] =>
        (periods ?? [])
            .filter((p) => p?.open)
            .map((p) => ({
                open: { day: p.open.day ?? 0, hour: p.open.hour ?? 0, minute: p.open.minute ?? 0, ...(p.open.date ? { date: p.open.date } : {}) },
                close: p.close
                    ? { day: p.close.day ?? 0, hour: p.close.hour ?? 0, minute: p.close.minute ?? 0, ...(p.close.date ? { date: p.close.date } : {}) }
                    : null,
            }));
    return {
        periods: mapPeriods(regular?.periods ?? current?.periods),
        current_periods: mapPeriods(current?.periods).filter((p) => p.open.date),
        weekday_text: regular?.weekdayDescriptions ?? current?.weekdayDescriptions ?? [],
        utc_offset_minutes: utcOffsetMinutes ?? null,
    };
}
