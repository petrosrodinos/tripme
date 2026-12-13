import { useState, type FC } from "react";
import { useParams } from "react-router-dom";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { useAgencyAlerts } from "@/features/agency-workspace/hooks/use-workspace";
import type { AlertStatus } from "@/features/agency-workspace/interfaces/workspace.interfaces";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { AlertCard } from "../components/alert-card";
import { PageTitle } from "../components/page-title";

/** SOS, travellers away from their group, missed meeting points and rain on the plan, across trips (spec §12.10). */
const AlertsPage: FC = () => {
    const { agencyId = "" } = useParams();
    const [status, setStatus] = useState<AlertStatus>("open");
    const alerts = useAgencyAlerts(agencyId, status);
    usePageMetadata({ title: "Alerts" });

    return (
        <>
            <PageTitle title="Alerts" subtitle="Guides and owners get these as notifications too. Refreshed every 30 seconds." />
            <Segmented<AlertStatus>
                className="mb-4 w-fit"
                size="sm"
                label="Show alerts"
                value={status}
                onChange={setStatus}
                options={[
                    { value: "open", label: "Open" },
                    { value: "resolved", label: "Handled" },
                    { value: "all", label: "All" },
                ]}
            />
            {alerts.isPending ? (
                <div className="flex flex-col gap-3">
                    {Array.from({ length: 3 }).map((_, i) => (
                        <Skeleton key={i} className="h-24 rounded-lg" />
                    ))}
                </div>
            ) : alerts.isError ? (
                <EmptyState icon={Bell} title="Couldn't load the alerts" description={alerts.error.message} action={<Button onClick={() => void alerts.refetch()}>Retry</Button>} />
            ) : !alerts.data.data.length ? (
                <EmptyState
                    icon={Bell}
                    title={status === "open" ? "All clear" : "Nothing here"}
                    description={status === "open" ? "No SOS, nobody away from their group, no rain on the plan. Alerts show up here and on your phone." : undefined}
                />
            ) : (
                <div className="flex flex-col gap-3">
                    {alerts.data.data.map((a) => (
                        <AlertCard key={a.id} alert={a} agencyId={agencyId} />
                    ))}
                    {alerts.data.pagination.total > alerts.data.data.length && <p className="text-center text-[13px] text-muted-text">Showing the latest {alerts.data.data.length} of {alerts.data.pagination.total}.</p>}
                </div>
            )}
        </>
    );
};

export default AlertsPage;
