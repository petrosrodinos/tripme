/** Plan length, 1–12 h (§3.9). */
export const DayPlanDurationFormOptions: { id: number; label: string }[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((h) => ({ id: h, label: `${h} hour${h === 1 ? "" : "s"}` }));

/** How the plan's length is given: a duration, or an end time (the API accepts either). */
export const PlanLengthModes = { DURATION: "duration", END_TIME: "end_time" } as const;
export type PlanLengthMode = (typeof PlanLengthModes)[keyof typeof PlanLengthModes];

export const DayPlanLengthFormOptions: { id: PlanLengthMode; label: string }[] = [
    { id: PlanLengthModes.DURATION, label: "Duration" },
    { id: PlanLengthModes.END_TIME, label: "End time" },
];
