import type { LatLng } from "@/features/places/interfaces/places.interfaces";
import type { PackBBox } from "@/features/offline-packs/interfaces/offline-packs.interfaces";
import type { MapViewport } from "@/stores/map";
import { distanceMeters } from "@/lib/geo";

const M_PER_DEG = 111_320;
const round = (n: number) => Math.round(n * 10_000) / 10_000;

/** Square box that contains a circle (the API takes a bounding box). */
export const bboxAround = (center: LatLng, radius: number): PackBBox => {
    const dLat = radius / M_PER_DEG;
    const dLng = radius / (M_PER_DEG * Math.cos((center.lat * Math.PI) / 180));
    return { min_lat: round(center.lat - dLat), max_lat: round(center.lat + dLat), min_lng: round(center.lng - dLng), max_lng: round(center.lng + dLng) };
};

export const bboxOfViewport = (viewport: MapViewport | null): PackBBox | null => {
    const b = viewport?.bounds;
    if (!b) return null;
    return { min_lat: round(b.south), max_lat: round(b.north), min_lng: round(b.west), max_lng: round(b.east) };
};

/** Width and height of a box in km. */
export const bboxSizeKm = (b: PackBBox) => {
    const midLat = (b.min_lat + b.max_lat) / 2;
    return {
        width: distanceMeters({ lat: midLat, lng: b.min_lng }, { lat: midLat, lng: b.max_lng }) / 1000,
        height: distanceMeters({ lat: b.min_lat, lng: b.min_lng }, { lat: b.max_lat, lng: b.min_lng }) / 1000,
    };
};
