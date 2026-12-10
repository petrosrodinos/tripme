import { Paces, type Pace } from "@/features/day-plans/interfaces/day-plans.interfaces";

export const DayPlanPaceFormOptions: { id: Pace; label: string; description: string }[] = [
    { id: Paces.RELAXED, label: "Relaxed", description: "Fewer stops, longer visits" },
    { id: Paces.NORMAL, label: "Normal", description: "A balanced day" },
    { id: Paces.PACKED, label: "Packed", description: "See as much as possible" },
];

export const getDayPlanPaceLabel = (id: Pace | string) => DayPlanPaceFormOptions.find((o) => o.id === id)?.label ?? "Normal";
