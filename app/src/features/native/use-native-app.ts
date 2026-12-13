import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { App as CapApp } from "@capacitor/app";
import { useAuthStore } from "@/stores/auth";
import { useNativeStore, getNativeStoreState } from "@/stores/native";
import { LocationPermissions, useLocationStore } from "@/stores/location";
import { useSharingGroups } from "@/features/groups/hooks/use-groups";
import { useAppName } from "@/features/my-trips/hooks/use-apply-branding";
import { isNative } from "./platform";
import { registerNativePush } from "./native-push";
import { startBackgroundSharing, type BackgroundWatch } from "./background-location";

/** Whether the native app is in the foreground (module-level: read from plugin callbacks). */
let foreground = true;

/**
 * The native shell's wiring (spec §12.3), mounted once inside the router. No-op on the web.
 * Push registration while signed in; notification taps and app links open their screen;
 * background location sharing while the user turned it on and shares with at least one group.
 */
export const useNativeApp = () => {
    const native = isNative();
    const navigate = useNavigate();
    const loggedIn = useAuthStore((s) => s.isLoggedIn);
    const background = useNativeStore((s) => s.backgroundSharing);
    const permission = useLocationStore((s) => s.permission);
    const sharing = useSharingGroups().length > 0;
    const appName = useAppName();
    const navigateRef = useRef(navigate);
    navigateRef.current = navigate;

    // App state + app links (https://<app host>/groups/… opens here when the domain is associated).
    useEffect(() => {
        if (!native) return;
        const subs = [
            CapApp.addListener("appStateChange", ({ isActive }) => {
                foreground = isActive;
            }),
            CapApp.addListener("appUrlOpen", ({ url }) => {
                try {
                    const u = new URL(url);
                    navigateRef.current(`${u.pathname}${u.search}${u.hash}`);
                } catch {
                    // Not a URL we handle.
                }
            }),
        ];
        return () => subs.forEach((p) => void p.then((h) => h.remove()));
    }, [native]);

    // Push: register on sign-in (sign-out removes the token; see useSignout).
    useEffect(() => {
        if (!native || !loggedIn) return;
        let undo: (() => void) | null = null;
        let alive = true;
        void registerNativePush((url) => navigateRef.current(url)).then((u) => (alive ? (undo = u) : u()));
        return () => {
            alive = false;
            undo?.();
        };
    }, [native, loggedIn]);

    // Background location sharing.
    const active = native && loggedIn && background && sharing && permission === LocationPermissions.GRANTED;
    useEffect(() => {
        if (!active) return;
        let watch: BackgroundWatch | null = null;
        let cancelled = false;
        void startBackgroundSharing({
            appName,
            isForeground: () => foreground,
            onEnded: (reason) => {
                // Sharing or the trip ended, or the OS permission was refused: off until turned on again.
                getNativeStoreState().setBackgroundSharing(false);
                getNativeStoreState().setStoppedReason(reason);
            },
        })
            .then((w) => (cancelled ? void w.stop() : (watch = w)))
            .catch(() => getNativeStoreState().setBackgroundSharing(false));
        return () => {
            cancelled = true;
            void watch?.stop();
        };
    }, [active, appName]);
};
