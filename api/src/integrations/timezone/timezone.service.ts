import { Global, Injectable, Module } from '@nestjs/common';
import type { LatLng } from '@/shared/utils/geo/geo.utils';
import { timeZoneAt, zoneOffsetMinutes } from '@/shared/utils/time/timezone.utils';

/** Place-local time zones from coordinates, computed on the server (no provider call). */
@Injectable()
export class TimezoneService {
    zone(point: LatLng): string | null {
        return timeZoneAt(point);
    }

    async offsetMinutes(point: LatLng, at: Date): Promise<number | null> {
        const zone = timeZoneAt(point);
        return zone ? zoneOffsetMinutes(zone, at) : null;
    }
}

@Global()
@Module({ providers: [TimezoneService], exports: [TimezoneService] })
export class TimezoneModule {}
