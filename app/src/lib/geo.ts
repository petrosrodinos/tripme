import type { LatLng } from "@/features/places/interfaces/places.interfaces";

const R = 6371000;
const rad = (d: number) => (d * Math.PI) / 180;

export const distanceMeters = (a: LatLng, b: LatLng) => {
    const dLat = rad(b.lat - a.lat);
    const dLng = rad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
};

export const bearingDegrees = (a: LatLng, b: LatLng) => {
    const y = Math.sin(rad(b.lng - a.lng)) * Math.cos(rad(b.lat));
    const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lng - a.lng));
    return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
};

/** Decodes a Google encoded polyline. */
export const decodePolyline = (encoded: string): LatLng[] => {
    const points: LatLng[] = [];
    let index = 0;
    let lat = 0;
    let lng = 0;
    while (index < encoded.length) {
        for (const axis of [0, 1]) {
            let result = 0;
            let shift = 0;
            let byte: number;
            do {
                byte = encoded.charCodeAt(index++) - 63;
                result |= (byte & 0x1f) << shift;
                shift += 5;
            } while (byte >= 0x20);
            const delta = result & 1 ? ~(result >> 1) : result >> 1;
            if (axis === 0) lat += delta;
            else lng += delta;
        }
        points.push({ lat: lat / 1e5, lng: lng / 1e5 });
    }
    return points;
};

/** Distance along a path to the point on it closest to `p`, plus the off-path distance. */
export const projectOnPath = (path: LatLng[], p: LatLng) => {
    let best = { along: 0, off: Infinity };
    let acc = 0;
    for (let i = 0; i < path.length - 1; i++) {
        const a = path[i];
        const b = path[i + 1];
        const seg = distanceMeters(a, b);
        const steps = Math.max(1, Math.ceil(seg / 50));
        for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            const q = { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t };
            const d = distanceMeters(q, p);
            if (d < best.off) best = { along: acc + seg * t, off: d };
        }
        acc += seg;
    }
    return best;
};

export const pathLength = (path: LatLng[]) => path.slice(1).reduce((sum, p, i) => sum + distanceMeters(path[i], p), 0);
