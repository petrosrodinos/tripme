import { create } from "zustand";
import { devtools, persist } from "zustand/middleware";
import type { LatLng } from "@/features/places/interfaces/places.interfaces";

const STORE_KEY = "tripme-location";

export const LocationPermissions = { UNKNOWN: "unknown", GRANTED: "granted", DENIED: "denied", DISMISSED: "dismissed" } as const;
export type LocationPermission = (typeof LocationPermissions)[keyof typeof LocationPermissions];

export interface GpsPosition extends LatLng {
    accuracy: number;
    heading: number | null;
    speed: number | null;
    timestamp: number;
}

interface LocationState {
    permission: LocationPermission;
    /** Live GPS fix (never sent anywhere except as a request's centre). */
    position: GpsPosition | null;
    /** Compass heading from device orientation, when available. */
    compass: number | null;
    /** Point the user explores around when location is off ("virtual location"). */
    virtual: (LatLng & { label: string | null }) | null;
    following: boolean;
    error: string | null;
    setPermission: (permission: LocationPermission) => void;
    setPosition: (position: GpsPosition) => void;
    setCompass: (heading: number | null) => void;
    setVirtual: (virtual: (LatLng & { label: string | null }) | null) => void;
    setFollowing: (following: boolean) => void;
    setError: (error: string | null) => void;
}

export const useLocationStore = create<LocationState>()(
    devtools(
        persist(
            (set) => ({
                permission: LocationPermissions.UNKNOWN,
                position: null,
                compass: null,
                virtual: null,
                following: true,
                error: null,
                setPermission: (permission) => set({ permission }),
                setPosition: (position) => set({ position, error: null }),
                setCompass: (compass) => set({ compass }),
                setVirtual: (virtual) => set({ virtual }),
                setFollowing: (following) => set({ following }),
                setError: (error) => set({ error }),
            }),
            // Only the user's choice and virtual point persist; live coordinates never do.
            { name: STORE_KEY, partialize: (s) => ({ permission: s.permission, virtual: s.virtual }) },
        ),
        { name: STORE_KEY },
    ),
);

export const getLocationStoreState = () => useLocationStore.getState();

/** Where "nearby" is computed from: live GPS when available, else the virtual location. */
export const useActiveLocation = (): (LatLng & { source: "gps" | "virtual"; label?: string | null }) | null => {
    const position = useLocationStore((s) => s.position);
    const virtual = useLocationStore((s) => s.virtual);
    const permission = useLocationStore((s) => s.permission);
    if (permission === LocationPermissions.GRANTED && position) return { lat: position.lat, lng: position.lng, source: "gps" };
    if (virtual) return { lat: virtual.lat, lng: virtual.lng, label: virtual.label, source: "virtual" };
    return null;
};
