import { PushNotifications } from "@capacitor/push-notifications";
import axiosInstance from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import { getLocationStoreState } from "@/stores/location";
import { nativePlatform } from "./platform";

const TOKEN_KEY = "tripme-native-push-token";

/**
 * Native push (FCM; APNs through FCM on iOS). The device token is registered with the API, which sends every
 * notification (alerts, announcements, invites, rain) to it alongside the web subscriptions.
 */
export const registerNativePush = async (onOpen: (url: string) => void): Promise<() => void> => {
    const platform = nativePlatform();
    if (!platform) return () => undefined;
    const handles = await Promise.all([
        PushNotifications.addListener("registration", async ({ value }) => {
            localStorage.setItem(TOKEN_KEY, value);
            const pos = getLocationStoreState().position;
            const area = pos ? { lat: Number(pos.lat.toFixed(2)), lng: Number(pos.lng.toFixed(2)) } : {};
            await axiosInstance.post(ApiRoutes.notifications.devices, { token: value, platform, ...area }).catch(() => undefined);
        }),
        PushNotifications.addListener("registrationError", () => undefined),
        // A tapped notification opens its screen (the same `url` the web notifications carry).
        PushNotifications.addListener("pushNotificationActionPerformed", ({ notification }) => {
            const url = (notification.data as { url?: string } | undefined)?.url;
            if (url && url.startsWith("/")) onOpen(url);
        }),
    ]);
    let status = await PushNotifications.checkPermissions();
    if (status.receive === "prompt" || status.receive === "prompt-with-rationale") status = await PushNotifications.requestPermissions();
    if (status.receive === "granted") await PushNotifications.register();
    return () => handles.forEach((h) => void h.remove());
};

/** Asks for notification permission (again) and registers; true when this phone can get notifications. */
export const ensureNativePush = async (): Promise<boolean> => {
    if (!nativePlatform()) return false;
    let status = await PushNotifications.checkPermissions();
    if (status.receive === "prompt" || status.receive === "prompt-with-rationale") status = await PushNotifications.requestPermissions();
    if (status.receive !== "granted") return false;
    await PushNotifications.register();
    return true;
};

/** Whether this phone has a registered token. */
export const hasNativePushToken = () => !!localStorage.getItem(TOKEN_KEY);

/** Refreshes the rain-alert area (≈ 1 km rounded here, ≈ 10 km kept by the server). */
export const syncNativePushArea = async (at: { lat: number; lng: number }) => {
    const token = localStorage.getItem(TOKEN_KEY);
    const platform = nativePlatform();
    if (!token || !platform) return;
    await axiosInstance.post(ApiRoutes.notifications.devices, { token, platform, lat: Number(at.lat.toFixed(2)), lng: Number(at.lng.toFixed(2)) });
};

/** Sign-out: this phone stops getting the account's notifications. Call while still signed in. */
export const unregisterNativePush = async (): Promise<void> => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token || !nativePlatform()) return;
    localStorage.removeItem(TOKEN_KEY);
    await axiosInstance.delete(ApiRoutes.notifications.devices, { data: { token } }).catch(() => undefined);
    await PushNotifications.unregister().catch(() => undefined);
};
