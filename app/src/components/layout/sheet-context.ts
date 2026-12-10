import { createContext, useContext, useEffect } from "react";
import { useSheetStore, type SheetSnap } from "@/stores/sheet";

/** DOM node inside the map area where pages portal their floating controls. */
export const MapOverlayContext = createContext<HTMLElement | null>(null);
export const useMapOverlayNode = () => useContext(MapOverlayContext);

/** Sets the mobile sheet snap when a screen mounts (e.g. lists open at "page", Explore at "peek"). */
export const useSheetSnap = (snap: SheetSnap, deps: unknown[] = []) => {
    const setSnap = useSheetStore((s) => s.setSnap);
    useEffect(() => {
        setSnap(snap);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [snap, setSnap, ...deps]);
};
