import { ListItemSorts, type ListItem, type ListItemSort } from "@/features/lists/interfaces/lists.interfaces";
import type { LatLng, PlaceCategory } from "@/features/places/interfaces/places.interfaces";
import { distanceMeters } from "@/lib/geo";

export interface ListItemView extends ListItem {
    /** Distance from the active location, computed on the device (works offline). */
    distance: number | null;
}

/** Case- and accent-insensitive name match. */
export const normalizeText = (s: string) =>
    s
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .toLowerCase()
        .trim();

interface ListItemsFilter {
    q: string;
    category: PlaceCategory | null;
    sort: ListItemSort;
    from: LatLng | null;
}

/** Search, category filter and sort on the device, so every combination also works offline. */
export const filterListItems = (items: ListItem[], { q, category, sort, from }: ListItemsFilter): ListItemView[] => {
    const needle = normalizeText(q);
    const out = items
        .filter((i) => (!category || i.category === category) && (!needle || normalizeText(i.name).includes(needle)))
        .map((i) => ({ ...i, distance: from ? distanceMeters(from, i) : null }));
    switch (sort) {
        case ListItemSorts.NAME:
            return out.sort((a, b) => a.name.localeCompare(b.name));
        case ListItemSorts.DISTANCE:
            return from ? out.sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0)) : out;
        case ListItemSorts.CUSTOM:
            return out.sort((a, b) => a.position - b.position || a.added_at.localeCompare(b.added_at));
        default:
            return out.sort((a, b) => b.added_at.localeCompare(a.added_at));
    }
};
