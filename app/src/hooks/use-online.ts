import { useSyncExternalStore } from "react";
import { onlineManager } from "@tanstack/react-query";

/** Connectivity as TanStack Query sees it (drives paused mutations and offline fallbacks). */
export const useOnline = () =>
    useSyncExternalStore(
        (cb) => onlineManager.subscribe(cb),
        () => onlineManager.isOnline(),
        () => true,
    );
