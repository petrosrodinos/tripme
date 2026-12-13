import { registerPlugin } from "@capacitor/core";
import type { BackgroundGeolocationPlugin } from "@capacitor-community/background-geolocation";
import { distanceMeters } from "@/lib/geo";
import { sendLocation } from "@/features/groups/services/groups.services";

const BackgroundGeolocation = registerPlugin<BackgroundGeolocationPlugin>("BackgroundGeolocation");

/** Battery: a new fix only after moving this far (walking pace; spec §12.3)… */
const DISTANCE_FILTER_M = 50;
/** …and at most one update to the API per this interval. */
const MIN_INTERVAL_MS = 30_000;

export interface BackgroundWatch {
    stop: () => Promise<void>;
}

/**
 * Keeps sharing the phone's position with the user's groups while the app is closed or the screen is off.
 * Android shows a persistent notification and iOS the blue location indicator while it runs.
 * `onEnded` fires when the API says nobody receives it any more (sharing or the trip ended) and when
 * permission is refused; the watcher is stopped then.
 */
export const startBackgroundSharing = async (opts: { appName: string; isForeground: () => boolean; onEnded: (reason: "no-groups" | "denied") => void }): Promise<BackgroundWatch> => {
    let last: { at: number; lat: number; lng: number } | null = null;
    let inFlight = false;
    let id: string | null = null;
    const stop = async () => {
        if (id) await BackgroundGeolocation.removeWatcher({ id }).catch(() => undefined);
        id = null;
    };
    id = await BackgroundGeolocation.addWatcher(
        {
            backgroundTitle: `${opts.appName} is sharing your location`,
            backgroundMessage: "With your travel group. Turn it off in the group.",
            requestPermissions: true,
            stale: false,
            distanceFilter: DISTANCE_FILTER_M,
        },
        (pos, err) => {
            if (err) {
                if (err.code === "NOT_AUTHORIZED") {
                    void stop();
                    opts.onEnded("denied");
                }
                return;
            }
            // In the foreground the app's own GPS watch already shares (use-share-location).
            if (!pos || opts.isForeground() || inFlight) return;
            const now = Date.now();
            if (last && now - last.at < MIN_INTERVAL_MS && distanceMeters(last, { lat: pos.latitude, lng: pos.longitude }) < DISTANCE_FILTER_M * 4) return;
            inFlight = true;
            const prev = last;
            last = { at: now, lat: pos.latitude, lng: pos.longitude };
            sendLocation({ lat: pos.latitude, lng: pos.longitude, accuracy: Math.round(pos.accuracy), heading: pos.bearing })
                .then((res) => {
                    if (res.shared_with === 0) {
                        void stop();
                        opts.onEnded("no-groups");
                    }
                })
                .catch(() => {
                    last = prev;
                })
                .finally(() => {
                    inFlight = false;
                });
        },
    );
    return { stop };
};

export const openLocationSettings = () => BackgroundGeolocation.openSettings();
