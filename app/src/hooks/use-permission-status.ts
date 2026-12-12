import { useEffect, useState } from "react";
import { LocationPermissions, useLocationStore } from "@/stores/location";
import type { PermissionKind } from "@/stores/permission-help";

export type PermissionAccess = "granted" | "prompt" | "denied" | "unsupported";

const isSupported = (kind: PermissionKind) => (kind === "location" ? "geolocation" in navigator : "Notification" in window);

/** Best guess without the Permissions API (older Safari): what the Notification API or the app last saw. */
const fallback = (kind: PermissionKind, locationPermission: string): PermissionAccess => {
    if (kind === "notifications") return Notification.permission === "default" ? "prompt" : Notification.permission;
    if (locationPermission === LocationPermissions.GRANTED) return "granted";
    return locationPermission === LocationPermissions.DENIED ? "denied" : "prompt";
};

/** Live browser permission state (updates when the user changes it in the browser's site settings). */
export const usePermissionStatus = (kind: PermissionKind): PermissionAccess => {
    const locationPermission = useLocationStore((s) => s.permission);
    const [browserState, setBrowserState] = useState<PermissionState | null>(null);

    useEffect(() => {
        if (!isSupported(kind) || !navigator.permissions) return;
        let alive = true;
        let watched: PermissionStatus | null = null;
        const onChange = () => watched && alive && setBrowserState(watched.state);
        navigator.permissions
            .query({ name: kind === "location" ? "geolocation" : "notifications" })
            .then((status) => {
                if (!alive) return;
                watched = status;
                setBrowserState(status.state);
                status.addEventListener("change", onChange);
            })
            .catch(() => undefined);
        return () => {
            alive = false;
            watched?.removeEventListener("change", onChange);
        };
    }, [kind]);

    if (!isSupported(kind)) return "unsupported";
    return browserState ?? fallback(kind, locationPermission);
};
