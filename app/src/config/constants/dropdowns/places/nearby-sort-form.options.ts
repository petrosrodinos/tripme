import type { NearbySort } from "@/features/places/interfaces/places.interfaces";

export const NearbySortFormOptions: { id: NearbySort; label: string }[] = [
    { id: "recommended", label: "Recommended" },
    { id: "nearest", label: "Nearest" },
    { id: "top_rated", label: "Top rated" },
];

export const getNearbySortLabel = (id: NearbySort) => NearbySortFormOptions.find((o) => o.id === id)?.label ?? "Recommended";
