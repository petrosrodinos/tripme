import { create } from "zustand";
import { devtools, persist } from "zustand/middleware";

const STORE_KEY = "tripme-photo-lookup";

interface PhotoLookupState {
    /** Place identified from the last lookup photo; the photo stays in memory only. */
    placeId: string | null;
    photo: Blob | null;
    setResult: (placeId: string | null, photo: Blob | null) => void;
    clear: () => void;
}

export const usePhotoLookupStore = create<PhotoLookupState>()(
    devtools(
        persist(
            (set) => ({
                placeId: null,
                photo: null,
                setResult: (placeId, photo) => set({ placeId, photo }),
                clear: () => set({ placeId: null, photo: null }),
            }),
            // Nothing is persisted: lookup photos are never stored (§3.11).
            { name: STORE_KEY, partialize: () => ({}) },
        ),
        { name: STORE_KEY },
    ),
);
