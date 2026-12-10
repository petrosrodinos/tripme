import type { TravelMode } from "@/features/users/interfaces/users.interfaces";

export const TravelModeFormOptions: { id: TravelMode; label: string; verb: string }[] = [
    { id: "WALK", label: "Walk", verb: "walk" },
    { id: "BICYCLE", label: "Bike", verb: "ride" },
    { id: "DRIVE", label: "Drive", verb: "drive" },
];

export const getTravelModeLabel = (id: TravelMode) => TravelModeFormOptions.find((o) => o.id === id)?.label ?? id;
export const getTravelModeVerb = (id: TravelMode) => TravelModeFormOptions.find((o) => o.id === id)?.verb ?? "travel";
