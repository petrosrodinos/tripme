// eslint-disable-next-line @typescript-eslint/no-require-imports -- CommonJS module; esModuleInterop is off
import polyline = require('@mapbox/polyline');

export interface LatLng {
    lat: number;
    lng: number;
}

export interface BoundingBox {
    minLat: number;
    maxLat: number;
    minLng: number;
    maxLng: number;
}

const EARTH_RADIUS_M = 6_371_000;
const METERS_PER_DEG_LAT = 111_320;

const toRad = (d: number) => (d * Math.PI) / 180;
const toDeg = (r: number) => (r * 180) / Math.PI;

export function haversineMeters(a: LatLng, b: LatLng): number {
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Initial bearing from a to b in degrees (0 = north, clockwise). */
export function bearingDegrees(a: LatLng, b: LatLng): number {
    const y = Math.sin(toRad(b.lng - a.lng)) * Math.cos(toRad(b.lat));
    const x = Math.cos(toRad(a.lat)) * Math.sin(toRad(b.lat)) - Math.sin(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.cos(toRad(b.lng - a.lng));
    return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/** Smallest absolute angle between two bearings (0..180). */
export function angleDiff(a: number, b: number): number {
    const d = Math.abs(a - b) % 360;
    return d > 180 ? 360 - d : d;
}

export function boundingBox(center: LatLng, radiusM: number): BoundingBox {
    const dLat = radiusM / METERS_PER_DEG_LAT;
    const cos = Math.max(0.01, Math.cos(toRad(center.lat)));
    const dLng = radiusM / (METERS_PER_DEG_LAT * cos);
    return {
        minLat: Math.max(-90, center.lat - dLat),
        maxLat: Math.min(90, center.lat + dLat),
        minLng: center.lng - dLng,
        maxLng: center.lng + dLng,
    };
}

/**
 * Prisma `where` fragment for points inside a bounding box. Handles the ±180° longitude wrap by
 * splitting into two ranges (standard Prisma filters, no PostGIS).
 */
export function bboxWhere(box: BoundingBox) {
    const latFilter = { lat: { gte: box.minLat, lte: box.maxLat } };
    if (box.minLng < -180) {
        return { ...latFilter, OR: [{ lng: { gte: box.minLng + 360, lte: 180 } }, { lng: { gte: -180, lte: box.maxLng } }] };
    }
    if (box.maxLng > 180) {
        return { ...latFilter, OR: [{ lng: { gte: box.minLng, lte: 180 } }, { lng: { gte: -180, lte: box.maxLng - 360 } }] };
    }
    return { ...latFilter, lng: { gte: box.minLng, lte: box.maxLng } };
}

/** Rounds a point to a grid cell of roughly `cellMeters`, for shared cache keys. */
export function gridKey(point: LatLng, cellMeters: number): string {
    const latStep = cellMeters / METERS_PER_DEG_LAT;
    const latIdx = Math.floor(point.lat / latStep);
    const cellLat = (latIdx + 0.5) * latStep;
    const lngStep = cellMeters / (METERS_PER_DEG_LAT * Math.max(0.01, Math.cos(toRad(cellLat))));
    const lngIdx = Math.floor(point.lng / lngStep);
    return `${latIdx}:${lngIdx}`;
}

/** Center of the grid cell a point falls in (so requests in one cell query the same point). */
export function gridCenter(point: LatLng, cellMeters: number): LatLng {
    const latStep = cellMeters / METERS_PER_DEG_LAT;
    const lat = (Math.floor(point.lat / latStep) + 0.5) * latStep;
    const lngStep = cellMeters / (METERS_PER_DEG_LAT * Math.max(0.01, Math.cos(toRad(lat))));
    const lng = (Math.floor(point.lng / lngStep) + 0.5) * lngStep;
    return { lat, lng };
}

/** Coarse coordinates (≈1 km) for logs and rate-limit keys; never log exact positions. */
export function coarse(point: LatLng): string {
    return `${point.lat.toFixed(2)},${point.lng.toFixed(2)}`;
}

export function decodePolyline(encoded: string): LatLng[] {
    return polyline.decode(encoded).map(([lat, lng]) => ({ lat, lng }));
}

export function encodePolyline(points: LatLng[]): string {
    return polyline.encode(points.map((p) => [p.lat, p.lng]));
}

export function polylineLengthMeters(points: LatLng[]): number {
    let total = 0;
    for (let i = 1; i < points.length; i++) total += haversineMeters(points[i - 1], points[i]);
    return total;
}

/**
 * Projects a point onto a polyline. Returns the distance from the line (offset) and the distance
 * along the line from its start to the projection point. Uses a local equirectangular projection
 * per segment, accurate enough for corridors up to tens of km.
 */
export function projectOntoPolyline(point: LatLng, line: LatLng[]): { offsetM: number; alongM: number; segmentIndex: number } {
    let best = { offsetM: Infinity, alongM: 0, segmentIndex: 0 };
    let cumulative = 0;
    for (let i = 1; i < line.length; i++) {
        const a = line[i - 1];
        const b = line[i];
        const segLen = haversineMeters(a, b);
        const cos = Math.cos(toRad(a.lat));
        const ax = 0,
            ay = 0;
        const bx = (b.lng - a.lng) * cos * METERS_PER_DEG_LAT;
        const by = (b.lat - a.lat) * METERS_PER_DEG_LAT;
        const px = (point.lng - a.lng) * cos * METERS_PER_DEG_LAT;
        const py = (point.lat - a.lat) * METERS_PER_DEG_LAT;
        const len2 = bx * bx + by * by;
        const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * bx + (py - ay) * by) / len2));
        const dx = px - t * bx;
        const dy = py - t * by;
        const offset = Math.sqrt(dx * dx + dy * dy);
        if (offset < best.offsetM) best = { offsetM: offset, alongM: cumulative + t * segLen, segmentIndex: i - 1 };
        cumulative += segLen;
    }
    if (line.length === 1) best = { offsetM: haversineMeters(point, line[0]), alongM: 0, segmentIndex: 0 };
    return best;
}

/** Evenly spaced sample points along a polyline (always includes the first and last point). */
export function samplePolyline(line: LatLng[], spacingM: number, maxSamples: number): LatLng[] {
    if (line.length === 0) return [];
    const total = polylineLengthMeters(line);
    const step = Math.max(spacingM, total / Math.max(1, maxSamples - 1));
    const samples: LatLng[] = [line[0]];
    let nextAt = step;
    let cumulative = 0;
    for (let i = 1; i < line.length; i++) {
        const a = line[i - 1];
        const b = line[i];
        const seg = haversineMeters(a, b);
        while (seg > 0 && cumulative + seg >= nextAt) {
            const t = (nextAt - cumulative) / seg;
            samples.push({ lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t });
            nextAt += step;
        }
        cumulative += seg;
    }
    const last = line[line.length - 1];
    if (haversineMeters(samples[samples.length - 1], last) > step / 4) samples.push(last);
    return samples.slice(0, maxSamples);
}

/** Simplifies a polyline by keeping points at least `minSpacingM` apart (for request payload size). */
export function thinPolyline(line: LatLng[], minSpacingM: number): LatLng[] {
    if (line.length <= 2) return line;
    const out = [line[0]];
    for (let i = 1; i < line.length - 1; i++) {
        if (haversineMeters(out[out.length - 1], line[i]) >= minSpacingM) out.push(line[i]);
    }
    out.push(line[line.length - 1]);
    return out;
}

export function isValidLatLng(p: Partial<LatLng> | undefined | null): p is LatLng {
    return !!p && typeof p.lat === 'number' && typeof p.lng === 'number' && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
}
