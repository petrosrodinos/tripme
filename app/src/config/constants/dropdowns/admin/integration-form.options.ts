import type { IntegrationName } from "@/features/admin/interfaces/admin.interfaces";

export const IntegrationFormOptions: { id: IntegrationName; label: string }[] = [
    { id: "GOOGLE_PLACES", label: "Google Places" },
    { id: "GOOGLE_ROUTES", label: "Google Routes" },
    { id: "GOOGLE_STATIC_MAPS", label: "Google Static Maps" },
    { id: "WIKIPEDIA", label: "Wikipedia" },
    { id: "WIKIDATA", label: "Wikidata" },
    { id: "AI", label: "AI provider" },
    { id: "WEB_SEARCH", label: "Web search" },
    { id: "WEATHER", label: "Weather (Open-Meteo)" },
    { id: "STORAGE", label: "Photo storage" },
    { id: "GEOCODING", label: "Geocoding (Nominatim)" },
];

export const getIntegrationLabel = (id: string) => IntegrationFormOptions.find((o) => o.id === id)?.label ?? id;
