import type { TripStatus } from '../interfaces/agencies.interface';

export const DAY_MS = 86_400_000;

/** 'YYYY-MM-DD' ↔ the UTC midnight Prisma stores for a DATE column. */
export const toDate = (day: string) => new Date(`${day}T00:00:00.000Z`);
export const toDay = (date: Date) => date.toISOString().slice(0, 10);
export const todayUtc = () => toDate(new Date().toISOString().slice(0, 10));

export const statusOf = (trip: { starts_on: Date; ends_on: Date }): TripStatus => {
    const today = todayUtc();
    if (trip.starts_on > today) return 'upcoming';
    if (trip.ends_on < today) return 'past';
    return 'ongoing';
};

/**
 * The trip is running (with a day's margin either side for time zones): staff see emergency cards,
 * alerts fire and the AI guide uses the agency's knowledge.
 */
export const isRunning = (trip: { starts_on: Date; ends_on: Date }, now = new Date()) => now.getTime() >= trip.starts_on.getTime() - DAY_MS && now.getTime() < trip.ends_on.getTime() + 2 * DAY_MS;

/** Running, or starting within the next `days` days: travellers already plan with the trip's knowledge. */
export const isCurrentOrSoon = (trip: { starts_on: Date; ends_on: Date }, days = 14, now = new Date()) =>
    now.getTime() >= trip.starts_on.getTime() - days * DAY_MS && now.getTime() < trip.ends_on.getTime() + 2 * DAY_MS;
