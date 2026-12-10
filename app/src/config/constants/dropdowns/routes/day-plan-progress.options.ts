import { PlanProgressSteps, type PlanProgressStep } from "@/features/day-plans/interfaces/day-plans.interfaces";

/** Planner steps in the order the API streams them; "repairing" only appears when needed. */
export const DayPlanProgressOptions: { id: PlanProgressStep; label: string; optional?: boolean }[] = [
    { id: PlanProgressSteps.FINDING_PLACES, label: "Finding places…" },
    { id: PlanProgressSteps.CHECKING_HOURS, label: "Checking hours and weather…" },
    { id: PlanProgressSteps.PLANNING, label: "Planning the route…" },
    { id: PlanProgressSteps.ROUTING, label: "Checking the timing…" },
    { id: PlanProgressSteps.REPAIRING, label: "Fixing opening-hours conflicts…", optional: true },
];
