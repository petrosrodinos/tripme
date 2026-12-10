/** Saved tab sections (segmented control) and the phone List / Map toggle. */
export const SavedSections = { LISTS: "lists", JOURNAL: "journal" } as const;
export type SavedSection = (typeof SavedSections)[keyof typeof SavedSections];

export const SavedSectionOptions: { id: SavedSection; label: string }[] = [
    { id: SavedSections.LISTS, label: "Lists" },
    { id: SavedSections.JOURNAL, label: "Journal" },
];

export const ListMapViews = { LIST: "list", MAP: "map" } as const;
export type ListMapView = (typeof ListMapViews)[keyof typeof ListMapViews];

export const ListMapViewOptions: { id: ListMapView; label: string }[] = [
    { id: ListMapViews.LIST, label: "List" },
    { id: ListMapViews.MAP, label: "Map" },
];
