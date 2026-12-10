import { Routes } from "@/routes/routes";

/** Admin navigation tabs. */
export const AdminSectionFormOptions: { id: string; label: string }[] = [
    { id: Routes.admin.integrations, label: "Integrations" },
    { id: Routes.admin.usage, label: "Usage" },
    { id: Routes.admin.jobs, label: "Jobs" },
    { id: Routes.admin.summaries, label: "Summaries" },
];
