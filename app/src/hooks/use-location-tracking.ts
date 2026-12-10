import { useEffect, useRef } from "react";
import { getLocationStoreState, LocationPermissions, useLocationStore } from "@/stores/location";
import { getMapStoreState } from "@/stores/map";

/** Asks for location (call only after the pre-permission explanation, never on first paint). */
export const requestLocation = (): Promise<boolean> =>
    new Promise((resolve) => {
        if (!("geolocation" in navigator)) {
            getLocationStoreState().setPermission(LocationPermissions.DENIED);
            resolve(false);
            return;
        }
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const s = getLocationStoreState();
                s.setPermission(LocationPermissions.GRANTED);
                s.setFollowing(true);
                s.setPosition({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy, heading: pos.coords.heading, speed: pos.coords.speed, timestamp: pos.timestamp });
                getMapStoreState().panTo({ lat: pos.coords.latitude, lng: pos.coords.longitude }, 15);
                resolve(true);
            },
            (err) => {
                const s = getLocationStoreState();
                s.setPermission(err.code === err.PERMISSION_DENIED ? LocationPermissions.DENIED : LocationPermissions.GRANTED);
                s.setError(err.code === err.PERMISSION_DENIED ? "Location permission denied" : "Couldn't get your location");
                resolve(false);
            },
            { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 },
        );
    });

/**
 * Foreground GPS tracking with watchPosition (high accuracy). Stops while the tab is hidden to save
 * battery. In follow mode the map recentres at most once per second.
 */
export const useLocationTracking = () => {
    const permission = useLocationStore((s) => s.permission);
    const lastPan = useRef(0);

    useEffect(() => {
        if (permission !== LocationPermissions.GRANTED || !("geolocation" in navigator)) return;
        let watchId: number | null = null;

        const start = () => {
            if (watchId != null) return;
            watchId = navigator.geolocation.watchPosition(
                (pos) => {
                    const s = getLocationStoreState();
                    const next = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy, heading: pos.coords.heading, speed: pos.coords.speed, timestamp: pos.timestamp };
                    s.setPosition(next);
                    if (s.following && Date.now() - lastPan.current > 1000) {
                        lastPan.current = Date.now();
                        getMapStoreState().panTo({ lat: next.lat, lng: next.lng });
                    }
                },
                (err) => {
                    const s = getLocationStoreState();
                    if (err.code === err.PERMISSION_DENIED) s.setPermission(LocationPermissions.DENIED);
                    s.setError(err.message);
                },
                { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 },
            );
        };
        const stop = () => {
            if (watchId != null) navigator.geolocation.clearWatch(watchId);
            watchId = null;
        };
        const onVisibility = () => (document.hidden ? stop() : start());

        start();
        document.addEventListener("visibilitychange", onVisibility);
        return () => {
            stop();
            document.removeEventListener("visibilitychange", onVisibility);
        };
    }, [permission]);

    // Compass heading (heading cone, photo lookup).
    useEffect(() => {
        if (permission !== LocationPermissions.GRANTED) return;
        const onOrientation = (e: DeviceOrientationEvent & { webkitCompassHeading?: number }) => {
            const heading = e.webkitCompassHeading ?? (e.absolute && e.alpha != null ? 360 - e.alpha : null);
            getLocationStoreState().setCompass(heading != null ? Math.round(heading) : null);
        };
        const event = "ondeviceorientationabsolute" in window ? "deviceorientationabsolute" : "deviceorientation";
        window.addEventListener(event, onOrientation as EventListener);
        return () => window.removeEventListener(event, onOrientation as EventListener);
    }, [permission]);
};
