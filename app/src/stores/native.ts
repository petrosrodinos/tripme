import { create } from "zustand";
import { devtools, persist } from "zustand/middleware";

const STORE_KEY = "tripme-native";

interface NativeState {
    /**
     * Native apps only: keep sharing the location with my groups while the app is closed (spec §12.3).
     * Off by default; this device only; turned on after the in-app explanation, before the OS prompt.
     */
    backgroundSharing: boolean;
    /** Why background sharing last stopped by itself (shown once in the group). Not persisted. */
    stoppedReason: "no-groups" | "denied" | null;
    setBackgroundSharing: (on: boolean) => void;
    setStoppedReason: (r: NativeState["stoppedReason"]) => void;
}

export const useNativeStore = create<NativeState>()(
    devtools(
        persist(
            (set) => ({
                backgroundSharing: false,
                stoppedReason: null,
                setBackgroundSharing: (backgroundSharing) => set({ backgroundSharing, stoppedReason: null }),
                setStoppedReason: (stoppedReason) => set({ stoppedReason }),
            }),
            { name: STORE_KEY, partialize: (s) => ({ backgroundSharing: s.backgroundSharing }) },
        ),
        { name: "native" },
    ),
);

export const getNativeStoreState = () => useNativeStore.getState();
