import type { TripFilter, TripStatus } from "@/features/agencies/interfaces/agencies.interfaces";

export const TripStatusFormOptions: { id: TripStatus; label: string }[] = [
    { id: "ongoing", label: "On now" },
    { id: "upcoming", label: "Upcoming" },
    { id: "past", label: "Past" },
];

export const TripStatusFilterOptions: { id: TripFilter; label: string }[] = [...TripStatusFormOptions, { id: "all", label: "All" }];

export const getTripStatusLabel = (id: string) => TripStatusFormOptions.find((o) => o.id === id)?.label ?? id;
