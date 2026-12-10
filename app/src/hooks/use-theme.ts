import { useEffect, useSyncExternalStore } from "react";
import { usePreferences } from "@/features/users/hooks/use-users";

const darkQuery = "(prefers-color-scheme: dark)";
const subscribe = (cb: () => void) => {
    const mql = window.matchMedia(darkQuery);
    mql.addEventListener("change", cb);
    return () => mql.removeEventListener("change", cb);
};

/** "light" | "dark" after resolving the SYSTEM preference. */
export const useResolvedTheme = (): "light" | "dark" => {
    const { theme } = usePreferences();
    const systemDark = useSyncExternalStore(subscribe, () => window.matchMedia(darkQuery).matches, () => false);
    if (theme === "DARK") return "dark";
    if (theme === "LIGHT") return "light";
    return systemDark ? "dark" : "light";
};

/** Applies the theme class and the matching theme-color meta (PWA status bar). */
export const useApplyTheme = () => {
    const resolved = useResolvedTheme();
    useEffect(() => {
        const root = document.documentElement;
        root.classList.toggle("dark", resolved === "dark");
        root.style.colorScheme = resolved;
        document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", resolved === "dark" ? "#181715" : "#faf9f5"));
    }, [resolved]);
    return resolved;
};
