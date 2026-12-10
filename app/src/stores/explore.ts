import { create } from "zustand";
import { devtools, persist } from "zustand/middleware";
import type { LatLng, NearbySort, PlaceCategory } from "@/features/places/interfaces/places.interfaces";

const STORE_KEY = "tripme-explore";

export const SavedFilters = { ALL: "all", HIDE: "hide" } as const;
/** "all" lists, "hide", or one list id. */
export type SavedFilter = string;

interface ExploreState {
    /** null = use the default categories from preferences. */
    categories: PlaceCategory[] | null;
    radius: number | null;
    sort: NearbySort;
    indoorOnly: boolean;
    savedFilter: SavedFilter;
    /** Centre of the last nearby fetch (movement-aware refresh compares against it). */
    fetchCenter: LatLng | null;
    /** Explicit area chosen with "Search this area" (overrides the live position until recenter). */
    areaCenter: LatLng | null;
    /** Search text (not persisted). */
    q: string;
    setQ: (q: string) => void;
    setCategories: (categories: PlaceCategory[] | null) => void;
    setRadius: (radius: number | null) => void;
    setSort: (sort: NearbySort) => void;
    setIndoorOnly: (indoorOnly: boolean) => void;
    setSavedFilter: (savedFilter: SavedFilter) => void;
    setFetchCenter: (center: LatLng | null) => void;
    setAreaCenter: (center: LatLng | null) => void;
    reset: () => void;
}

const defaults = { categories: null, radius: null, sort: "recommended" as NearbySort, indoorOnly: false, savedFilter: SavedFilters.ALL };

export const useExploreStore = create<ExploreState>()(
    devtools(
        persist(
            (set) => ({
                ...defaults,
                fetchCenter: null,
                areaCenter: null,
                q: "",
                setQ: (q) => set({ q }),
                setCategories: (categories) => set({ categories }),
                setRadius: (radius) => set({ radius }),
                setSort: (sort) => set({ sort }),
                setIndoorOnly: (indoorOnly) => set({ indoorOnly }),
                setSavedFilter: (savedFilter) => set({ savedFilter }),
                setFetchCenter: (fetchCenter) => set({ fetchCenter }),
                setAreaCenter: (areaCenter) => set({ areaCenter }),
                reset: () => set(defaults),
            }),
            { name: STORE_KEY, partialize: (s) => ({ categories: s.categories, radius: s.radius, sort: s.sort, savedFilter: s.savedFilter }) },
        ),
        { name: STORE_KEY },
    ),
);

export const getExploreStoreState = () => useExploreStore.getState();
