import type { LatLng, PlaceCategory } from "@/features/places/interfaces/places.interfaces";
import { INDOOR_CATEGORIES } from "@/features/places/interfaces/places.interfaces";
import type { PlaceSnapshot } from "@/features/lists/interfaces/lists.interfaces";
import type { RouteStop, Waypoint } from "@/features/routes/interfaces/routes.interfaces";
import { ROUTE_LIMITS } from "@/features/routes/interfaces/routes.interfaces";
import type { WeatherForecast, WeatherHour } from "@/features/weather/interfaces/weather.interfaces";
import type { RouteEndpoint } from "@/stores/active-route";
import { CURRENT_LOCATION_LABEL } from "@/config/constants/dropdowns/routes/route-kind.options";
import { distanceMeters } from "@/lib/geo";

/** Waypoint for an endpoint; "My location" resolves to the frozen anchor (or null when unknown). */
export const endpointToWaypoint = (endpoint: RouteEndpoint | null, anchor: LatLng | null): Waypoint | null => {
    if (!endpoint) return null;
    if (endpoint.type === "current") return anchor ? { label: CURRENT_LOCATION_LABEL, lat: anchor.lat, lng: anchor.lng } : null;
    const { label, lat, lng, place_id, google_place_id } = endpoint;
    return { label, lat, lng, ...(place_id ? { place_id } : {}), ...(google_place_id ? { google_place_id } : {}) };
};

export const endpointLabel = (endpoint: RouteEndpoint | null) => (!endpoint ? "" : endpoint.type === "current" ? CURRENT_LOCATION_LABEL : endpoint.label);

/** Saved waypoints labelled "My location" without a place re-open as the live location (plan on desktop, open on phone). */
export const waypointToEndpoint = (w: Waypoint): RouteEndpoint =>
    w.label === CURRENT_LOCATION_LABEL && !w.place_id ? { type: "current" } : { type: "place", label: w.label, lat: w.lat, lng: w.lng, place_id: w.place_id, google_place_id: w.google_place_id };

export const snapshotToStop = (s: PlaceSnapshot, visitMinutes?: number): RouteStop => ({
    label: s.name,
    lat: s.lat,
    lng: s.lng,
    place_id: s.place_id,
    category: s.category,
    ...(visitMinutes ? { visit_minutes: visitMinutes } : {}),
});

export const stopToSnapshot = (s: RouteStop & { thumbnail_url?: string | null }): PlaceSnapshot | null =>
    s.place_id ? { place_id: s.place_id, name: s.label, category: (s.category as PlaceCategory) ?? "OTHER", lat: s.lat, lng: s.lng, thumbnail_url: s.thumbnail_url ?? null } : null;

/** Only the fields the API accepts for a stop. */
export const cleanStop = (s: RouteStop): RouteStop => ({
    label: s.label.slice(0, 200),
    lat: s.lat,
    lng: s.lng,
    ...(s.place_id ? { place_id: s.place_id } : {}),
    ...(s.google_place_id ? { google_place_id: s.google_place_id } : {}),
    ...(s.visit_minutes ? { visit_minutes: Math.min(ROUTE_LIMITS.maxVisitMinutes, Math.max(ROUTE_LIMITS.minVisitMinutes, Math.round(s.visit_minutes))) } : {}),
    ...(s.category ? { category: s.category } : {}),
    ...(s.why ? { why: s.why.slice(0, 300) } : {}),
    ...(s.is_break ? { is_break: true } : {}),
});

export const isIndoor = (category: string | undefined) => !!category && INDOOR_CATEGORIES.includes(category as PlaceCategory);

/** Forecast hour closest to a time (within 90 min), from the 48 h hourly forecast. */
export const weatherAt = (forecast: WeatherForecast | null | undefined, iso: string): WeatherHour | null => {
    if (!forecast) return null;
    const t = new Date(iso).getTime();
    let best: WeatherHour | null = null;
    let bestDiff = Infinity;
    for (const h of forecast.hourly) {
        const diff = Math.abs(new Date(h.time).getTime() - t);
        if (diff < bestDiff) {
            best = h;
            bestDiff = diff;
        }
    }
    return bestDiff <= 90 * 60_000 ? best : null;
};

export const rainLikely = (h: { precipitation_probability: number | null } | null | undefined) => (h?.precipitation_probability ?? 0) >= 60;

/** The part of a path from its start up to `alongM` metres (the "travelled" line). */
export const subPath = (path: LatLng[], alongM: number): LatLng[] => {
    if (path.length < 2 || alongM <= 0) return [];
    const out: LatLng[] = [path[0]];
    let acc = 0;
    for (let i = 0; i < path.length - 1; i++) {
        const seg = distanceMeters(path[i], path[i + 1]);
        if (acc + seg >= alongM) {
            const t = seg ? (alongM - acc) / seg : 0;
            out.push({ lat: path[i].lat + (path[i + 1].lat - path[i].lat) * t, lng: path[i].lng + (path[i + 1].lng - path[i].lng) * t });
            return out;
        }
        out.push(path[i + 1]);
        acc += seg;
    }
    return out;
};

const pad = (n: number) => String(n).padStart(2, "0");

/** Device-local "YYYY-MM-DDTHH:mm" for datetime-local inputs. */
export const toLocalInputValue = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const toLocalDateValue = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toLocalTimeValue = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Departure ISO to send, or undefined for "Leave now" (also when the chosen time has passed). */
export const effectiveDeparture = (iso: string | null | undefined): string | undefined => {
    if (!iso) return undefined;
    return new Date(iso).getTime() > Date.now() + 60_000 ? iso : undefined;
};

export const sameStops = (a: { place_id?: string; visit_minutes?: number }[], b: { place_id?: string; visit_minutes?: number }[]) =>
    a.length === b.length && a.every((s, i) => s.place_id === b[i].place_id && (s.visit_minutes ?? 0) === (b[i].visit_minutes ?? 0));

export const newSessionToken = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

/** "km 12" / "mi 7.5" position along the route. */
export const formatAlong = (meters: number, units: "METRIC" | "IMPERIAL") => {
    const v = units === "IMPERIAL" ? meters / 1609.34 : meters / 1000;
    return `${units === "IMPERIAL" ? "mi" : "km"} ${v < 10 ? v.toFixed(1) : Math.round(v)}`;
};

/** Applies a live "reorder" proposal: passed stops keep their place, the remaining ones follow `order` (place ids). */
export const applyLiveOrder = <T>(all: T[], idOf: (x: T) => string | undefined, passedIds: Set<string>, order: string[]): T[] => {
    const isPassed = (x: T) => {
        const id = idOf(x);
        return !!id && passedIds.has(id);
    };
    const passed = all.filter(isPassed);
    const rest = all.filter((x) => !isPassed(x));
    const byId = new Map(rest.map((x) => [idOf(x), x] as const));
    const ordered = order.map((id) => byId.get(id)).filter((x): x is T => x !== undefined);
    return [...passed, ...ordered, ...rest.filter((x) => !ordered.includes(x))];
};

/** Minutes from a start to an end "HH:mm" on the same day; an end at or before the start means the next day (as the API does). */
export const planSpanMinutes = (start: string, end: string): number => {
    const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
    const diff = toMin(end) - toMin(start);
    return diff > 0 ? diff : diff + 24 * 60;
};
