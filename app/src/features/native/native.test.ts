import { beforeEach, describe, expect, it, vi } from "vitest";

// ── Mocks: Capacitor plugins, the API client and the location API call ──
const watcher: { cb?: (pos?: unknown, err?: { code?: string }) => void; removed: string[] } = { removed: [] };
const push = {
    listeners: {} as Record<string, (e: unknown) => void>,
    receive: "prompt" as string,
    register: vi.fn(async () => undefined),
    unregister: vi.fn(async () => undefined),
};
vi.mock("@capacitor/core", () => ({
    Capacitor: { isNativePlatform: () => true, getPlatform: () => "android" },
    registerPlugin: () => ({
        addWatcher: vi.fn(async (_opts: unknown, cb: typeof watcher.cb) => {
            watcher.cb = cb;
            return "w1";
        }),
        removeWatcher: vi.fn(async ({ id }: { id: string }) => void watcher.removed.push(id)),
        openSettings: vi.fn(),
    }),
}));
vi.mock("@capacitor/push-notifications", () => ({
    PushNotifications: {
        addListener: vi.fn(async (name: string, fn: (e: unknown) => void) => {
            push.listeners[name] = fn;
            return { remove: vi.fn() };
        }),
        checkPermissions: vi.fn(async () => ({ receive: push.receive })),
        requestPermissions: vi.fn(async () => ({ receive: "granted" })),
        register: push.register,
        unregister: push.unregister,
    },
}));
const api = { post: vi.fn(async () => ({ data: {} })), delete: vi.fn(async () => ({ data: {} })) };
vi.mock("@/config/api/axios", () => ({ default: api }));
vi.mock("@/stores/location", () => ({ getLocationStoreState: () => ({ position: { lat: 35.338712, lng: 25.144221 } }) }));
const sendLocation = vi.fn(async () => ({ accepted: true, shared_with: 1 }));
vi.mock("@/features/groups/services/groups.services", () => ({ sendLocation: (...a: unknown[]) => sendLocation(...(a as [])) }));

const store = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });

const fix = (lat: number, lng: number) => ({ latitude: lat, longitude: lng, accuracy: 8, bearing: 90, altitude: null, altitudeAccuracy: null, simulated: false, speed: 1, time: Date.now() });
const flush = () => new Promise((r) => setTimeout(r, 0));

describe("background location sharing", () => {
    beforeEach(() => {
        sendLocation.mockClear();
        watcher.removed = [];
    });

    it("sends only while the app is in the background, throttled, and stops when nobody receives it", async () => {
        const { startBackgroundSharing } = await import("./background-location");
        let fg = true;
        const onEnded = vi.fn();
        await startBackgroundSharing({ appName: "Acme", isForeground: () => fg, onEnded });
        watcher.cb!(fix(35.34, 25.13));
        expect(sendLocation).not.toHaveBeenCalled(); // foreground: the app's own GPS watch shares

        fg = false;
        watcher.cb!(fix(35.34, 25.13));
        await flush();
        expect(sendLocation).toHaveBeenCalledTimes(1);
        expect(sendLocation).toHaveBeenCalledWith({ lat: 35.34, lng: 25.13, accuracy: 8, heading: 90 });

        watcher.cb!(fix(35.3401, 25.1301)); // a few metres, seconds later: skipped
        await flush();
        expect(sendLocation).toHaveBeenCalledTimes(1);

        watcher.cb!(fix(35.36, 25.13)); // > 200 m: sent right away
        await flush();
        expect(sendLocation).toHaveBeenCalledTimes(2);

        sendLocation.mockResolvedValueOnce({ accepted: false, shared_with: 0 });
        watcher.cb!(fix(35.38, 25.13));
        await flush();
        await flush();
        expect(onEnded).toHaveBeenCalledWith("no-groups");
        expect(watcher.removed).toEqual(["w1"]);
    });

    it("stops and reports when location permission is refused", async () => {
        const { startBackgroundSharing } = await import("./background-location");
        const onEnded = vi.fn();
        await startBackgroundSharing({ appName: "Acme", isForeground: () => false, onEnded });
        watcher.cb!(undefined, { code: "NOT_AUTHORIZED" });
        await flush();
        expect(onEnded).toHaveBeenCalledWith("denied");
        expect(watcher.removed).toEqual(["w1"]);
    });
});

describe("native push", () => {
    it("asks permission, registers the FCM token with the API (area rounded), opens tapped notifications, and removes the token on sign-out", async () => {
        const { registerNativePush, unregisterNativePush } = await import("./native-push");
        const open = vi.fn();
        await registerNativePush(open);
        expect(push.register).toHaveBeenCalled();

        await push.listeners.registration({ value: "fcm_token_abcdefghijklmnopqrstuvwxyz" });
        expect(api.post).toHaveBeenCalledWith("/notifications/devices", { token: "fcm_token_abcdefghijklmnopqrstuvwxyz", platform: "android", lat: 35.34, lng: 25.14 });

        push.listeners.pushNotificationActionPerformed({ notification: { data: { url: "/trip/abc?tab=safety" } } });
        push.listeners.pushNotificationActionPerformed({ notification: { data: { url: "https://evil.example" } } });
        expect(open).toHaveBeenCalledTimes(1);
        expect(open).toHaveBeenCalledWith("/trip/abc?tab=safety");

        await unregisterNativePush();
        expect(api.delete).toHaveBeenCalledWith("/notifications/devices", { data: { token: "fcm_token_abcdefghijklmnopqrstuvwxyz" } });
        expect(push.unregister).toHaveBeenCalled();
        await unregisterNativePush(); // nothing stored any more: no second call
        expect(api.delete).toHaveBeenCalledTimes(1);
    });

    it("doesn't register when notifications are refused", async () => {
        push.register.mockClear();
        push.receive = "denied";
        const { ensureNativePush } = await import("./native-push");
        expect(await ensureNativePush()).toBe(false);
        expect(push.register).not.toHaveBeenCalled();
    });
});
