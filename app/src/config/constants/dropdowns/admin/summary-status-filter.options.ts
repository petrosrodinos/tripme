import type { SummaryLength, SummaryStatus } from "@/features/admin/interfaces/admin.interfaces";

export const SummaryStatusFormOptions: { id: SummaryStatus; label: string }[] = [
    { id: "READY", label: "Ready" },
    { id: "GENERATING", label: "Generating" },
    { id: "FAILED", label: "Failed" },
    { id: "NO_SOURCES", label: "No sources" },
    { id: "HIDDEN", label: "Hidden" },
];

export const SummaryStatusFilterOptions: { id: SummaryStatus | "all"; label: string }[] = [{ id: "all", label: "All statuses" }, ...SummaryStatusFormOptions];

export const getSummaryStatusLabel = (id: string) => SummaryStatusFormOptions.find((o) => o.id === id)?.label ?? id;

export const SummaryLengthFormOptions: { id: SummaryLength; label: string }[] = [
    { id: "SHORT", label: "Short" },
    { id: "LONG", label: "Long" },
];

export const getSummaryLengthLabel = (id: string) => SummaryLengthFormOptions.find((o) => o.id === id)?.label ?? id;
