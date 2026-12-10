import { PLACE_PARAM, CONVERSATION_PARAM } from "@/routes/routes";
import { getSheetStoreState } from "@/stores/sheet";

/** Search params that open the place sheet over the current screen. */
export const placeSearchParams = (placeId: string, conversationId?: string | null) => {
    const next = new URLSearchParams(window.location.search);
    next.set(PLACE_PARAM, placeId);
    if (conversationId) next.set(CONVERSATION_PARAM, conversationId);
    else next.delete(CONVERSATION_PARAM);
    return next;
};

/** Opens a place: sheet to half on phones (unless already taller). */
export const openPlaceSheet = (setSearchParams: (p: URLSearchParams) => void, placeId: string, conversationId?: string | null) => {
    setSearchParams(placeSearchParams(placeId, conversationId));
    const sheet = getSheetStoreState();
    if (window.matchMedia("(max-width: 767px)").matches) sheet.setSnap(conversationId ? "full" : sheet.snap === "full" || sheet.snap === "page" ? sheet.snap : "half");
};
