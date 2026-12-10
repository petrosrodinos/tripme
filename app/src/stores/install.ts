import { create } from "zustand";
import { devtools, persist } from "zustand/middleware";

const STORE_KEY = "tripme-install";

export interface BeforeInstallPromptEvent extends Event {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface InstallState {
    /** The browser's deferred install prompt (Chrome, Edge, Android). Not persisted. */
    promptEvent: BeforeInstallPromptEvent | null;
    /** Running as the installed app, or installed during this session. */
    installed: boolean;
    /** The one-time install banner was dismissed (§5.5). */
    bannerDismissed: boolean;
    setPromptEvent: (e: BeforeInstallPromptEvent | null) => void;
    setInstalled: (installed: boolean) => void;
    dismissBanner: () => void;
}

export const useInstallStore = create<InstallState>()(
    devtools(
        persist(
            (set) => ({
                promptEvent: null,
                installed: false,
                bannerDismissed: false,
                setPromptEvent: (promptEvent) => set({ promptEvent }),
                setInstalled: (installed) => set({ installed, ...(installed ? { promptEvent: null } : {}) }),
                dismissBanner: () => set({ bannerDismissed: true }),
            }),
            { name: STORE_KEY, partialize: (s) => ({ bannerDismissed: s.bannerDismissed }) },
        ),
        { name: "install" },
    ),
);

export const isStandalone = () =>
    window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** iPhone / iPad Safari: no install prompt, only Share → Add to Home Screen. */
export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/** Android phones / tablets (Chrome, Samsung Internet…), which can install from the browser menu. */
export const isAndroid = () => /android/i.test(navigator.userAgent);

/** Called once before React renders, so an early `beforeinstallprompt` is not missed. */
export const initInstallListeners = () => {
    const { setPromptEvent, setInstalled } = useInstallStore.getState();
    setInstalled(isStandalone());
    window.addEventListener("beforeinstallprompt", (e) => {
        e.preventDefault();
        setPromptEvent(e as BeforeInstallPromptEvent);
    });
    window.addEventListener("appinstalled", () => setInstalled(true));
    window.matchMedia("(display-mode: standalone)").addEventListener("change", (e) => e.matches && setInstalled(true));
};
