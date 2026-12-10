import { useEffect, useState } from "react";
import { isIos, useInstallStore } from "@/stores/install";

const SESSIONS_KEY = "tripme-sessions";

/**
 * Installing TripMe as an app. `install()` opens the browser's prompt where there is one; otherwise
 * (iOS, or a browser without a prompt) it asks the caller to show the manual steps.
 * The banner is offered once, after the user's second session (§5.5).
 */
export const useInstallPrompt = () => {
    const promptEvent = useInstallStore((s) => s.promptEvent);
    const installed = useInstallStore((s) => s.installed);
    const bannerDismissed = useInstallStore((s) => s.bannerDismissed);
    const setPromptEvent = useInstallStore((s) => s.setPromptEvent);
    const dismissBanner = useInstallStore((s) => s.dismissBanner);
    const [sessions, setSessions] = useState(() => Number(localStorage.getItem(SESSIONS_KEY) ?? 0));

    useEffect(() => {
        if (sessionStorage.getItem(SESSIONS_KEY)) return;
        sessionStorage.setItem(SESSIONS_KEY, "1");
        const next = Number(localStorage.getItem(SESSIONS_KEY) ?? 0) + 1;
        localStorage.setItem(SESSIONS_KEY, String(next));
        setSessions(next);
    }, []);

    const ios = isIos();
    /** Returns "manual" when there is no browser prompt and the steps must be shown instead. */
    const install = async (): Promise<"prompted" | "manual"> => {
        if (!promptEvent) return "manual";
        await promptEvent.prompt();
        await promptEvent.userChoice;
        // A prompt can only be used once; the browser fires a new event if it may be offered again.
        setPromptEvent(null);
        dismissBanner();
        return "prompted";
    };

    return {
        installed,
        ios,
        /** The browser can show its own install prompt. */
        canPrompt: !!promptEvent,
        /** Show an "Install app" entry: not installed yet, and either a prompt or manual steps exist. */
        available: !installed && (!!promptEvent || ios),
        bannerVisible: !installed && !!promptEvent && sessions >= 2 && !bannerDismissed,
        install,
        dismissBanner,
    };
};
