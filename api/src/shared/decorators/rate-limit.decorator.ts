import { applyDecorators } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** Route-level limits on top of the global defaults (spec §7.1). */
export const PerMinute = (limit: number) => applyDecorators(Throttle({ minute: { limit, ttl: MIN } }));
export const PerHour = (limit: number) => applyDecorators(Throttle({ hour: { limit, ttl: HOUR } }));
export const PerHourAndDay = (hour: number, day: number) => applyDecorators(Throttle({ hour: { limit: hour, ttl: HOUR }, day: { limit: day, ttl: DAY } }));
export const PerDay = (limit: number) => applyDecorators(Throttle({ day: { limit, ttl: DAY } }));

export const ThrottlerDefaults = [
    { name: 'minute', ttl: MIN, limit: 300 },
    { name: 'hour', ttl: HOUR, limit: 6000 },
    { name: 'day', ttl: DAY, limit: 40000 },
];
