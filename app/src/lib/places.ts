import type { PlaceAddress } from "@/features/places/interfaces/places.interfaces";

/** A Google Places Autocomplete session: one token from the first keystroke to the pick (billed as one session). */
export const newSessionToken = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

/** A place chosen in a form. Older entries may have no coordinates (typed before the place search). */
export interface PickedPlace {
    name: string;
    address: string | null;
    lat: number | null;
    lng: number | null;
    google_place_id: string | null;
    /** With `local`: the address in the country's own language. */
    local_address?: string | null;
}

export const toPickedPlace = (p: PlaceAddress): PickedPlace => ({ name: p.name, address: p.address, lat: p.lat, lng: p.lng, google_place_id: p.google_place_id, local_address: p.local_address });
