import * as SunCalc from "suncalc";
import type { LatLng } from "@/features/places/interfaces/places.interfaces";

const valid = (d: Date | null | undefined): Date | null => (d && !Number.isNaN(d.getTime()) ? d : null);

/** Sun and light times computed on the device (no API call, §3.10). Null near the poles. */
export const sunTimes = (point: LatLng, date = new Date()) => {
    const t = SunCalc.getTimes(date, point.lat, point.lng);
    return {
        sunrise: valid(t.sunrise),
        sunset: valid(t.sunset),
        goldenHourStart: valid(t.goldenHour),
        goldenHourMorningEnd: valid(t.goldenHourEnd),
        blueHourStart: valid(t.sunset),
        blueHourEnd: valid(t.dusk),
    };
};

/** Minutes until golden hour starts when it is within the next hour (viewpoint badge), 0 during it, else null. */
export const goldenHourIn = (point: LatLng, now = new Date()): number | null => {
    const { goldenHourStart, sunset } = sunTimes(point, now);
    if (!goldenHourStart || !sunset) return null;
    const mins = Math.round((goldenHourStart.getTime() - now.getTime()) / 60_000);
    if (mins > 0 && mins <= 60) return mins;
    if (now >= goldenHourStart && now < sunset) return 0;
    return null;
};
