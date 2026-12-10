// eslint-disable-next-line @typescript-eslint/no-require-imports -- CommonJS module; esModuleInterop is off
import tzlookup = require('@photostructure/tz-lookup');
import type { LatLng } from '@/shared/utils/geo/geo.utils';

/** IANA time zone for coordinates (offline lookup, no external call). */
export function timeZoneAt(point: LatLng): string | null {
    try {
        return tzlookup(point.lat, point.lng);
    } catch {
        return null;
    }
}

/** UTC offset in minutes (DST-aware) of an IANA zone at an instant. */
export function zoneOffsetMinutes(timeZone: string, at: Date): number {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    }).formatToParts(at);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
    return Math.round((asUtc - Math.floor(at.getTime() / 1000) * 1000) / 60_000);
}
