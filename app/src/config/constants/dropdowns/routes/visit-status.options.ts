import { VisitStatuses, type VisitStatus } from "@/features/routes/interfaces/routes.interfaces";

/** Opening-hours statuses (§3.8). Always shown with an icon and text, never colour alone. */
export const VisitStatusOptions: { id: VisitStatus; label: string }[] = [
    { id: VisitStatuses.OPEN, label: "Open during the visit" },
    { id: VisitStatuses.CLOSES_DURING, label: "Closes during the visit" },
    { id: VisitStatuses.NOT_OPEN_YET, label: "Not open yet" },
    { id: VisitStatuses.CLOSED, label: "Closed" },
    { id: VisitStatuses.UNKNOWN, label: "Hours unknown" },
];

export const getVisitStatusLabel = (id: VisitStatus | string) => VisitStatusOptions.find((o) => o.id === id)?.label ?? "Hours unknown";

/** "2 timing issues" */
export const getTimingIssuesLabel = (count: number) => (count === 0 ? "No timing issues" : `${count} timing issue${count === 1 ? "" : "s"}`);

export const CLOSED_WHEN_PASSING_LABEL = "Closed when you pass";
