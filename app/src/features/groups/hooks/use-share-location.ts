import { useEffect, useRef } from "react";
import { useLocationStore, LocationPermissions } from "@/stores/location";
import { distanceMeters } from "@/lib/geo";
import { sendLocation } from "../services/groups.services";
import { useSharingGroups } from "./use-groups";

/** At most one update per this interval while standing still… */
const MIN_INTERVAL_MS = 15_000;
/** …but right away (subject to FAST_INTERVAL_MS) after moving this far. */
const MOVE_METERS = 30;
const FAST_INTERVAL_MS = 5_000;

/**
 * Sends the device's GPS fix to the API while the user shares their location with at least one
 * group. Reuses the app's single GPS watch (useLocationTracking); nothing is sent while the app is
 * hidden (browsers stop GPS in the background anyway).
 */
export const useShareLocation = () => {
    const sharing = useSharingGroups().length > 0;
    const permission = useLocationStore((s) => s.permission);
    const last = useRef<{ at: number; lat: number; lng: number } | null>(null);
    const inFlight = useRef(false);

    useEffect(() => {
        if (!sharing || permission !== LocationPermissions.GRANTED) return;
        last.current = null;

        const maybeSend = () => {
            const pos = useLocationStore.getState().position;
            if (!pos || document.hidden || inFlight.current || !navigator.onLine) return;
            const now = Date.now();
            const prev = last.current;
            const moved = prev ? distanceMeters(prev, pos) : Infinity;
            const elapsed = prev ? now - prev.at : Infinity;
            if (!(elapsed >= MIN_INTERVAL_MS || (moved >= MOVE_METERS && elapsed >= FAST_INTERVAL_MS))) return;
            inFlight.current = true;
            last.current = { at: now, lat: pos.lat, lng: pos.lng };
            sendLocation({ lat: pos.lat, lng: pos.lng, accuracy: Math.round(pos.accuracy), heading: pos.heading })
                .catch(() => {
                    // Try again on the next fix.
                    last.current = prev;
                })
                .finally(() => {
                    inFlight.current = false;
                });
        };

        maybeSend();
        const unsubscribe = useLocationStore.subscribe((s, prev) => s.position !== prev.position && maybeSend());
        // Keeps "last seen" fresh while standing still (watchPosition may not fire without movement).
        const timer = setInterval(maybeSend, MIN_INTERVAL_MS);
        const onVisibility = () => !document.hidden && maybeSend();
        document.addEventListener("visibilitychange", onVisibility);
        return () => {
            unsubscribe();
            clearInterval(timer);
            document.removeEventListener("visibilitychange", onVisibility);
        };
    }, [sharing, permission]);
};
