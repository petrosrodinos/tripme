import { Binoculars, Castle, Church, Drama, Landmark, MapPin, Palette, Trees, Utensils, type LucideIcon } from "lucide-react";
import type { PlaceCategory } from "@/features/places/interfaces/places.interfaces";

/** Visual metadata per category (DESIGN.MD palette). Labels live in dropdowns/places. */
export const CATEGORY_STYLE: Record<PlaceCategory, { icon: LucideIcon; color: string; bg: string; text: string; soft: string }> = {
    LANDMARK: { icon: Landmark, color: "#b4532a", bg: "bg-cat-landmark", text: "text-cat-landmark", soft: "bg-cat-landmark/15" },
    MUSEUM: { icon: Palette, color: "#6b4fa3", bg: "bg-cat-museum", text: "text-cat-museum", soft: "bg-cat-museum/15" },
    RELIGIOUS: { icon: Church, color: "#8a6d1f", bg: "bg-cat-religious", text: "text-cat-religious", soft: "bg-cat-religious/15" },
    NATURE: { icon: Trees, color: "#3f7d4e", bg: "bg-cat-nature", text: "text-cat-nature", soft: "bg-cat-nature/15" },
    VIEWPOINT: { icon: Binoculars, color: "#2f7c8a", bg: "bg-cat-viewpoint", text: "text-cat-viewpoint", soft: "bg-cat-viewpoint/15" },
    HISTORIC: { icon: Castle, color: "#8a5a3c", bg: "bg-cat-historic", text: "text-cat-historic", soft: "bg-cat-historic/15" },
    CULTURE: { icon: Drama, color: "#b23a6b", bg: "bg-cat-culture", text: "text-cat-culture", soft: "bg-cat-culture/15" },
    FOOD: { icon: Utensils, color: "#c77700", bg: "bg-cat-food", text: "text-cat-food", soft: "bg-cat-food/15" },
    OTHER: { icon: MapPin, color: "#6c6a64", bg: "bg-cat-other", text: "text-cat-other", soft: "bg-cat-other/15" },
};

export const categoryStyle = (category: string | null | undefined) => CATEGORY_STYLE[(category as PlaceCategory) ?? "OTHER"] ?? CATEGORY_STYLE.OTHER;
