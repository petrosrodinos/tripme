import type { JobStatus } from "@/features/admin/interfaces/admin.interfaces";

export const JobStatusFormOptions: { id: JobStatus; label: string }[] = [
    { id: "FAILED", label: "Failed" },
    { id: "PENDING", label: "Pending" },
    { id: "RUNNING", label: "Running" },
    { id: "DONE", label: "Done" },
];

export const JobStatusFilterOptions: { id: JobStatus | "all"; label: string }[] = [{ id: "all", label: "All" }, ...JobStatusFormOptions];

export const getJobStatusLabel = (id: string) => JobStatusFormOptions.find((o) => o.id === id)?.label ?? id;
