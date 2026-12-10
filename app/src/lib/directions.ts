import type { LatLng } from "@/features/places/interfaces/places.interfaces";
import type { TravelMode } from "@/features/users/interfaces/users.interfaces";

const isApple = () => /iPad|iPhone|iPod|Macintosh/.test(navigator.userAgent) && "ontouchend" in document;

const GOOGLE_MODE: Record<string, string> = { WALK: "walking", BICYCLE: "bicycling", DRIVE: "driving" };
const APPLE_MODE: Record<string, string> = { WALK: "w", BICYCLE: "w", DRIVE: "d" };

export interface NavigationTarget extends LatLng {
    googlePlaceId?: string | null;
    name?: string;
}

/**
 * Deep link to turn-by-turn navigation (§3.4, §3.7): Apple Maps on iOS, Google Maps elsewhere.
 * Google Maps supports waypoints; Apple Maps gets origin → destination only.
 */
export const navigationUrl = (destination: NavigationTarget, mode: TravelMode | string, opts: { origin?: LatLng | null; waypoints?: LatLng[] } = {}): string => {
    const fmt = (p: LatLng) => `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;
    if (isApple() && !opts.waypoints?.length) {
        const params = new URLSearchParams({ daddr: fmt(destination), dirflg: APPLE_MODE[mode] ?? "w" });
        if (opts.origin) params.set("saddr", fmt(opts.origin));
        return `https://maps.apple.com/?${params}`;
    }
    const params = new URLSearchParams({ api: "1", destination: fmt(destination), travelmode: GOOGLE_MODE[mode] ?? "walking" });
    if (destination.googlePlaceId) params.set("destination_place_id", destination.googlePlaceId);
    if (opts.origin) params.set("origin", fmt(opts.origin));
    if (opts.waypoints?.length) params.set("waypoints", opts.waypoints.map(fmt).join("|"));
    return `https://www.google.com/maps/dir/?${params}`;
};
