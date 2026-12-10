import { useSyncExternalStore } from "react";

const MOBILE_BREAKPOINT = 768;
const DESKTOP_BREAKPOINT = 1024;

const subscribeTo = (query: string) => (callback: () => void) => {
    const mql = window.matchMedia(query);
    mql.addEventListener("change", callback);
    return () => mql.removeEventListener("change", callback);
};

const useMediaQuery = (query: string) => useSyncExternalStore(subscribeTo(query), () => window.matchMedia(query).matches, () => false);

/** < 768 px: bottom sheet + tab bar. */
export const useIsMobile = () => useMediaQuery(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);

/** ≥ 768 px: side panel + rail (tablet and desktop share the arrangement, DESIGN.MD). */
export const useIsDesktop = () => useMediaQuery(`(min-width: ${MOBILE_BREAKPOINT}px)`);

/** 768–1023 px: side panel is collapsible. */
export const useIsTablet = () => useMediaQuery(`(min-width: ${MOBILE_BREAKPOINT}px) and (max-width: ${DESKTOP_BREAKPOINT - 1}px)`);

export const usePrefersReducedMotion = () => useMediaQuery("(prefers-reduced-motion: reduce)");
