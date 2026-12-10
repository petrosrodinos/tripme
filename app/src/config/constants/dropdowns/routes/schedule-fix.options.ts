import { ScheduleFixTypes, type ScheduleFixType } from "@/features/routes/interfaces/routes.interfaces";

export const ScheduleFixTypeOptions: { id: ScheduleFixType; label: string; description: string }[] = [
    { id: ScheduleFixTypes.REORDER, label: "New stop order", description: "Visit the stops in a different order so each one is open when you get there." },
    { id: ScheduleFixTypes.DEPART, label: "Different departure time", description: "Keep your stops and order, and leave at another time." },
    { id: ScheduleFixTypes.REMOVE, label: "Skip a stop", description: "Remove the stop that will be closed." },
    { id: ScheduleFixTypes.NONE, label: "No better schedule", description: "We couldn't find a schedule with fewer issues." },
];

export const getScheduleFixTypeLabel = (id: ScheduleFixType | string) => ScheduleFixTypeOptions.find((o) => o.id === id)?.label ?? "Suggestion";
export const getScheduleFixTypeDescription = (id: ScheduleFixType | string) => ScheduleFixTypeOptions.find((o) => o.id === id)?.description ?? "";
