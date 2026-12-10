import { useCallback, useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "@/hooks/use-toast";
import { useInstallStore, isIos } from "@/stores/install";
import { useLocationStore } from "@/stores/location";
import { useMe, useUpdatePreferences } from "@/features/users/hooks/use-users";
import { deletePushSubscription, getPushConfig, savePushSubscription, sendTestPush } from "../services/notifications.services";

const AREA_SYNC_KEY = "tripme-push-area-sync";
const AREA_SYNC_EVERY_MS = 30 * 60_000;

export type PushSupport = "supported" | "needs-install" | "unsupported";

/** Web Push needs a service worker + PushManager; on iPhone / iPad only inside the installed app. */
export const pushSupport = (installed: boolean): PushSupport => {
    const capable = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    if (capable) return "supported";
    return isIos() && !installed ? "needs-install" : "unsupported";
};

const urlBase64ToUint8Array = (base64: string) => {
    const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
    const raw = atob(padded);
    return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

const currentSubscription = async () => {
    const reg = await navigator.serviceWorker.ready;
    return reg.pushManager.getSubscription();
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
    const [permission, setPermission] = useState<NotificationPermission>(() => ("Notification" in window ? Notification.permission : "default"));

    useEffect(() => {
        if (support !== "supported") return void setSubscribed(false);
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
            const config = await getPushConfig();
            if (!config.enabled || !config.public_key) throw new Error("Notifications aren't available on the server yet.");
            const result = await Notification.requestPermission();
            setPermission(result);
            if (result !== "granted") throw new Error("Notifications are blocked. Allow them for TripMe in your phone or browser settings, then try again.");
            const reg = await navigator.serviceWorker.ready;
            const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(config.public_key) }));
            await savePushSubscription(toInput(sub, position));
            localStorage.setItem(AREA_SYNC_KEY, String(Date.now()));
            await updatePrefs.mutateAsync({ rain_alerts: true });
        },
        onSuccess: () => {
            setSubscribed(true);
            toast({ title: "Rain alerts on", description: "We'll let you know when rain is about to start near you.", duration: 2500 });
        },
        onError: (e: Error) => toast({ title: "Couldn't turn on rain alerts", description: e.message, variant: "error" }),
    });

    const disable = useMutation({
        mutationFn: async () => {
            await updatePrefs.mutateAsync({ rain_alerts: false });
            const sub = support === "supported" ? await currentSubscription() : null;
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
    const enabled = !!me.data?.preferences.rain_alerts && pushSupport(installed) === "supported" && "Notification" in window && Notification.permission === "granted";
    const lat = position ? Number(position.lat.toFixed(2)) : null;
    const lng = position ? Number(position.lng.toFixed(2)) : null;

    useEffect(() => {
        if (!enabled || lat == null || lng == null) return;
        if (Date.now() - Number(localStorage.getItem(AREA_SYNC_KEY) ?? 0) < AREA_SYNC_EVERY_MS) return;
        localStorage.setItem(AREA_SYNC_KEY, String(Date.now()));
        currentSubscription()
            .then((sub) => sub && savePushSubscription(toInput(sub, { lat, lng })))
            .catch(() => localStorage.removeItem(AREA_SYNC_KEY));
    }, [enabled, lat, lng]);
};
