import { create } from "zustand";
import { devtools, persist } from "zustand/middleware";

const STORE_KEY = "tripme-sheet";

/** Mobile bottom-sheet snap points (DESIGN.MD): peek, half, full; "page" fills the screen above the tab bar. */
export const SheetSnaps = { PEEK: "peek", HALF: "half", FULL: "full", PAGE: "page" } as const;
export type SheetSnap = (typeof SheetSnaps)[keyof typeof SheetSnaps];

interface SheetState {
    snap: SheetSnap;
    /** Desktop / tablet side panel collapsed (tablet only). */
    panelCollapsed: boolean;
    setSnap: (snap: SheetSnap) => void;
    setPanelCollapsed: (collapsed: boolean) => void;
}

export const useSheetStore = create<SheetState>()(
    devtools(
        persist(
            (set) => ({
                snap: SheetSnaps.PEEK,
                panelCollapsed: false,
                setSnap: (snap) => set({ snap }),
                setPanelCollapsed: (panelCollapsed) => set({ panelCollapsed }),
            }),
            { name: STORE_KEY, partialize: (s) => ({ panelCollapsed: s.panelCollapsed }) },
        ),
        { name: STORE_KEY },
    ),
);

export const getSheetStoreState = () => useSheetStore.getState();
