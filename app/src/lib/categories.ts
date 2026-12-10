import type { PlaceCategory } from "@/features/places/interfaces/places.interfaces";

export const toggleCategory = (current: PlaceCategory[], c: PlaceCategory) => (current.includes(c) ? current.filter((x) => x !== c) : [...current, c]);
