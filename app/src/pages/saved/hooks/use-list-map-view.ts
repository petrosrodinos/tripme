import { useSheetSnap } from "@/components/layout/sheet-context";
import { ListMapViews, type ListMapView } from "@/config/constants/dropdowns/lists/saved-view.options";
import { SheetSnaps, useSheetStore } from "@/stores/sheet";

/**
 * Saved screens are full-screen lists on phones; "Map" lowers the sheet to peek so the shared map
 * shows the same places (DESIGN.MD "Non-map screens"). Desktop always shows both.
 */
export const useListMapView = (): [ListMapView, (view: ListMapView) => void] => {
    useSheetSnap(SheetSnaps.PAGE);
    const snap = useSheetStore((s) => s.snap);
    const setSnap = useSheetStore((s) => s.setSnap);
    const view = snap === SheetSnaps.PEEK ? ListMapViews.MAP : ListMapViews.LIST;
    return [view, (next) => setSnap(next === ListMapViews.MAP ? SheetSnaps.PEEK : SheetSnaps.PAGE)];
};
