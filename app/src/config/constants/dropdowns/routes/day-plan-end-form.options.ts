import { PlanEndModes, type PlanEndMode } from "@/features/day-plans/interfaces/day-plans.interfaces";

export const DayPlanEndFormOptions: { id: PlanEndMode; label: string }[] = [
    { id: PlanEndModes.SAME, label: "Back to start" },
    { id: PlanEndModes.PLACE, label: "A chosen place" },
    { id: PlanEndModes.ANYWHERE, label: "Anywhere" },
];
