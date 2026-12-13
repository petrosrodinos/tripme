import { useCallback, useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "@/hooks/use-toast";
import { useInstallStore, isIos } from "@/stores/install";
import { useLocationStore } from "@/stores/location";
import { showPermissionHelp } from "@/stores/permission-help";
import { useMe, useUpdatePreferences } from "@/features/users/hooks/use-users";
import { deletePushSubscription, getPushConfig, savePushSubscription, sendTestPush } from "../services/notifications.services";
import { isNative } from "@/features/native/platform";
import { ensureNativePush, hasNativePushToken, syncNativePushArea } from "@/features/native/native-push";

/** Thrown after the permission help dialog was already shown, so callers skip their own error toast. */
class PermissionHandledError extends Error {}

const AREA_SYNC_KEY = "tripme-push-area-sync";
const AREA_SYNC_EVERY_MS = 30 * 60_000;

export type PushSupport = "supported" | "needs-install" | "unsupported";

/** Web Push needs a service worker + PushManager; on iPhone / iPad only inside the installed app. The native apps use FCM. */
export const pushSupport = (installed: boolean): PushSupport => {
    if (isNative()) return "supported";
    const capable = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    if (capable) return "supported";
    return isIos() && !installed ? "needs-install" : "unsupported";
};

const urlBase64ToUint8Array = (base64: string) => {
    const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
    const raw = atob(padded);
    return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

/**
 * Asks for notification permission. If the browser has it blocked (so it can't prompt again),
 * shows the "allow notifications again" dialog and returns false.
 */
export const requestNotifications = async (): Promise<boolean> => {
    if (!("Notification" in window)) return false;
    if (Notification.permission === "granted") return true;
    if (Notification.permission === "denied") {
        showPermissionHelp("notifications");
        return false;
    }
    const result = await Notification.requestPermission();
    if (result === "denied") showPermissionHelp("notifications");
    return result === "granted";
};

/** The active service worker registration, or null when none is registered (`.ready` would wait forever, e.g. in `vite dev`). */
const activeRegistration = async () => {
    const existing = await navigator.serviceWorker.getRegistration();
    if (!existing) return null;
    return navigator.serviceWorker.ready;
};

const currentSubscription = async () => {
    const reg = await activeRegistration();
    return reg ? reg.pushManager.getSubscription() : null;
};

const toInput = (sub: PushSubscription, at: { lat: number; lng: number } | null) => {
    const json = sub.toJSON();
    return { endpoint: sub.endpoint, keys: { p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "" }, ...(at ? { lat: at.lat, lng: at.lng } : {}) };
};

/**
 * Rain alerts on this device: the account preference (`rain_alerts`) plus this device's push subscription.
 * Turning it on asks for notification permission and subscribes; turning it off unsubscribes.
 */
export const useRainAlerts = () => {
    const installed = useInstallStore((s) => s.installed);
    const position = useLocationStore((s) => s.position);
    const me = useMe();
    const updatePrefs = useUpdatePreferences({ silent: true });
    const support = pushSupport(installed);
    const [subscribed, setSubscribed] = useState<boolean | null>(null);
    const [permission, setPermission] = useState<NotificationPermission>(() => (isNative() ? "granted" : "Notification" in window ? Notification.permission : "default"));

    useEffect(() => {
        if (support !== "supported") return void setSubscribed(false);
        if (isNative()) return void setSubscribed(hasNativePushToken());
        let alive = true;
        currentSubscription()
            .then((s) => alive && setSubscribed(!!s))
            .catch(() => alive && setSubscribed(false));
        return () => {
            alive = false;
        };
    }, [support]);

    const enable = useMutation({
        mutationFn: async () => {
            if (isNative()) {
                // Native: the phone's FCM token gets every notification; rain alerts follow the account preference.
                if (!(await ensureNativePush())) throw new Error("Allow notifications for this app in your phone's settings.");
                if (position) await syncNativePushArea(position).catch(() => undefined);
                localStorage.setItem(AREA_SYNC_KEY, String(Date.now()));
                await updatePrefs.mutateAsync({ rain_alerts: true });
                return;
            }
            const config = await getPushConfig();
            if (!config.enabled || !config.public_key) throw new Error("Notifications aren't available on the server yet.");
            const allowed = await requestNotifications();
            setPermission(Notification.permission);
            if (!allowed) throw new PermissionHandledError();
            const reg = await activeRegistration();
            if (!reg) throw new Error("The app's service worker isn't running. Use the installed or production build (it isn't active in dev mode).");
            const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(config.public_key) }));
            await savePushSubscription(toInput(sub, position));
            localStorage.setItem(AREA_SYNC_KEY, String(Date.now()));
            await updatePrefs.mutateAsync({ rain_alerts: true });
        },
        onSuccess: () => {
            setSubscribed(true);
            toast({ title: "Rain alerts on", description: "We'll let you know when rain is about to start near you.", duration: 2500 });
        },
        // A blocked permission already opened the help dialog; no extra toast.
        onError: (e: Error) => !(e instanceof PermissionHandledError) && toast({ title: "Couldn't turn on rain alerts", description: e.message, variant: "error" }),
    });

    const disable = useMutation({
        mutationFn: async () => {
            await updatePrefs.mutateAsync({ rain_alerts: false });
            // Native: keep the device token (announcements, alerts and invites still need it).
            const sub = support === "supported" && !isNative() ? await currentSubscription() : null;
            if (sub) {
                await deletePushSubscription(sub.endpoint).catch(() => undefined);
                await sub.unsubscribe().catch(() => undefined);
            }
        },
        onSuccess: () => {
            setSubscribed(false);
            toast({ title: "Rain alerts off", duration: 1500 });
        },
        onError: (e: Error) => toast({ title: "Couldn't turn off rain alerts", description: e.message, variant: "error" }),
    });

    const test = useMutation({
        mutationFn: sendTestPush,
        onSuccess: (r) => toast({ title: r.sent ? "Test notification sent" : "No device received it", description: r.sent ? undefined : "Turn rain alerts off and on again on this device.", duration: 2500 }),
        onError: (e: Error) => toast({ title: "Test failed", description: e.message, variant: "error" }),
    });

    const prefOn = !!me.data?.preferences.rain_alerts;
    return {
        support,
        permission,
        /** On for this device: account preference on and this device subscribed. */
        on: prefOn && subscribed === true,
        loading: subscribed === null,
        busy: enable.isPending || disable.isPending,
        setOn: useCallback((v: boolean) => (v ? enable.mutate() : disable.mutate()), [enable, disable]),
        sendTest: () => test.mutate(),
        testing: test.isPending,
    };
};

/**
 * Keeps this device's rain-alert area current: when alerts are on and the GPS position is known,
 * re-sends the subscription with the position at most every 30 minutes.
 */
export const usePushAreaSync = () => {
    const position = useLocationStore((s) => s.position);
    const me = useMe();
    const installed = useInstallStore((s) => s.installed);
    const native = isNative();
    const enabled = !!me.data?.preferences.rain_alerts && pushSupport(installed) === "supported" && (native ? hasNativePushToken() : "Notification" in window && Notification.permission === "granted");
    const lat = position ? Number(position.lat.toFixed(2)) : null;
    const lng = position ? Number(position.lng.toFixed(2)) : null;

    useEffect(() => {
        if (!enabled || lat == null || lng == null) return;
        if (Date.now() - Number(localStorage.getItem(AREA_SYNC_KEY) ?? 0) < AREA_SYNC_EVERY_MS) return;
        localStorage.setItem(AREA_SYNC_KEY, String(Date.now()));
        (native ? syncNativePushArea({ lat, lng }) : currentSubscription().then((sub) => sub && savePushSubscription(toInput(sub, { lat, lng })))).catch(() =>
            localStorage.removeItem(AREA_SYNC_KEY),
        );
    }, [enabled, native, lat, lng]);
};
