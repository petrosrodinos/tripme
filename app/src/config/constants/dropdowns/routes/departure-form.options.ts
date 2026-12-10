export const DepartureModes = { NOW: "now", AT: "at" } as const;
export type DepartureMode = (typeof DepartureModes)[keyof typeof DepartureModes];

export const DepartureFormOptions: { id: DepartureMode; label: string }[] = [
    { id: DepartureModes.NOW, label: "Leave now" },
    { id: DepartureModes.AT, label: "Leave at…" },
];
