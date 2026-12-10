import type { PlaceCategory } from "@/features/places/interfaces/places.interfaces";

/** Canonical category labels: singular for rows / chips on a place, plural for filter chips. */
export const PlaceCategoryFormOptions: { id: PlaceCategory; label: string; chip: string; description: string }[] = [
    { id: "LANDMARK", label: "Landmark", chip: "Landmarks", description: "Landmarks & monuments" },
    { id: "MUSEUM", label: "Museum", chip: "Museums", description: "Museums & galleries" },
    { id: "RELIGIOUS", label: "Religious site", chip: "Religious", description: "Religious sites" },
    { id: "NATURE", label: "Park", chip: "Parks & nature", description: "Parks & nature" },
    { id: "VIEWPOINT", label: "Viewpoint", chip: "Viewpoints", description: "Viewpoints" },
    { id: "HISTORIC", label: "Historic site", chip: "Historic & ruins", description: "Historic sites & ruins" },
    { id: "CULTURE", label: "Culture", chip: "Culture", description: "Culture & entertainment" },
    { id: "FOOD", label: "Food & drink", chip: "Food & drink", description: "Food & drink" },
    { id: "OTHER", label: "Place", chip: "Other", description: "Other places" },
];

export const getPlaceCategoryLabel = (id: PlaceCategory | string) => PlaceCategoryFormOptions.find((o) => o.id === id)?.label ?? "Place";
export const getPlaceCategoryChipLabel = (id: PlaceCategory | string) => PlaceCategoryFormOptions.find((o) => o.id === id)?.chip ?? "Other";
