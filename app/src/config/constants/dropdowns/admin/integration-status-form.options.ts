import type { IntegrationStatus } from "@/features/admin/interfaces/admin.interfaces";

export const IntegrationStatusFormOptions: { id: IntegrationStatus; label: string; description: string }[] = [
    { id: "OK", label: "Healthy", description: "Calls are succeeding" },
    { id: "IDLE", label: "Idle", description: "No calls in the last 7 days" },
    { id: "DEGRADED", label: "Degraded", description: "More than 20 % of today's calls failed" },
    { id: "DOWN", label: "Down", description: "Circuit breaker is open" },
    { id: "BUDGET_EXHAUSTED", label: "Budget used up", description: "Daily call budget reached" },
];

export const getIntegrationStatusLabel = (id: string) => IntegrationStatusFormOptions.find((o) => o.id === id)?.label ?? id;
export const getIntegrationStatusDescription = (id: string) => IntegrationStatusFormOptions.find((o) => o.id === id)?.description ?? "";
