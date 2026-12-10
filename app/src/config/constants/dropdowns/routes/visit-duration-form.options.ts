import { formatMinutes } from "@/lib/format";

/** Visit duration per stop: 5 min – 6 h (§3.8). */
export const VisitDurationFormOptions: { id: number; label: string }[] = [5, 10, 15, 20, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300, 360].map((m) => ({ id: m, label: formatMinutes(m) }));

/** Options including a non-standard current value (e.g. 25 min picked by the planner). */
export const visitDurationOptionsFor = (current: number) =>
    VisitDurationFormOptions.some((o) => o.id === current) ? VisitDurationFormOptions : [...VisitDurationFormOptions, { id: current, label: formatMinutes(current) }].sort((a, b) => a.id - b.id);
