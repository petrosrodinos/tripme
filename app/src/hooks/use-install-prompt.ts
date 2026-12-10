import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const SESSIONS_KEY = "tripme-sessions";
const DISMISSED_KEY = "tripme-install-dismissed";

/** "Add to Home Screen", offered once after the user's second session (§5.5). */
export const useInstallPrompt = () => {
    const [event, setEvent] = useState<BeforeInstallPromptEvent | null>(null);
    const [visible, setVisible] = useState(false);

    useEffect(() => {
        if (!sessionStorage.getItem(SESSIONS_KEY)) {
            sessionStorage.setItem(SESSIONS_KEY, "1");
            localStorage.setItem(SESSIONS_KEY, String(Number(localStorage.getItem(SESSIONS_KEY) ?? 0) + 1));
        }
        const onPrompt = (e: Event) => {
            e.preventDefault();
            setEvent(e as BeforeInstallPromptEvent);
            const sessions = Number(localStorage.getItem(SESSIONS_KEY) ?? 0);
            if (sessions >= 2 && !localStorage.getItem(DISMISSED_KEY)) setVisible(true);
        };
        window.addEventListener("beforeinstallprompt", onPrompt);
        return () => window.removeEventListener("beforeinstallprompt", onPrompt);
    }, []);

    const install = async () => {
        if (!event) return;
        await event.prompt();
        await event.userChoice;
        localStorage.setItem(DISMISSED_KEY, "1");
        setVisible(false);
    };
    const dismiss = () => {
        localStorage.setItem(DISMISSED_KEY, "1");
        setVisible(false);
    };
    return { visible, install, dismiss };
};
