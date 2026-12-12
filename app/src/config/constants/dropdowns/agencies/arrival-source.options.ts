import type { ArrivalSource } from "@/features/groups/interfaces/groups.interfaces";

export const ArrivalSourceOptions: { id: ArrivalSource; label: string }[] = [
    { id: "AUTO", label: "Here (location)" },
    { id: "MANUAL", label: "Ticked by guide" },
];

export const getArrivalSourceLabel = (id: string) => ArrivalSourceOptions.find((o) => o.id === id)?.label ?? id;
