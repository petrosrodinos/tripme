import type { PackAreaMode } from "@/features/offline-packs/interfaces/offline-packs.interfaces";

export const PackAreaModeFormOptions: { id: PackAreaMode; label: string; description: string }[] = [
    { id: "VIEW", label: "Map view", description: "Everything in the visible map area (up to 20 × 20 km)." },
    { id: "RADIUS", label: "Around me", description: "A circle around your location or the map centre." },
    { id: "LIST", label: "A list", description: "All places in one of your lists." },
];

export const getPackAreaModeDescription = (id: PackAreaMode) => PackAreaModeFormOptions.find((o) => o.id === id)?.description ?? "";
