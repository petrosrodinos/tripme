import { useState, type FC } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Building2, Plus, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useAgencies } from "@/features/agencies/hooks/use-agencies";
import { getOrgRoleLabel } from "@/config/constants/dropdowns/agencies/org-role-form.options";
import { Routes } from "@/routes/routes";
import { AgencyFormDialog } from "../components/agency-form-dialog";
import { PageSkeleton } from "../components/page-skeleton";
import { PageTitle } from "../components/page-title";

/** Agencies I own or work for, and "Create your agency". */
const AgenciesPage: FC = () => {
    const agencies = useAgencies();
    const navigate = useNavigate();
    const [createOpen, setCreateOpen] = useState(false);

    if (agencies.isPending) return <PageSkeleton />;

    return (
        <>
            <PageTitle
                title="Your agencies"
                subtitle="Run group trips: invite travellers, assign guides and see everyone at the meeting point."
                actions={
                    agencies.data?.length ? (
                        <Button onClick={() => setCreateOpen(true)}>
                            <Plus /> New agency
                        </Button>
                    ) : null
                }
            />

            {agencies.isError ? (
                <EmptyState
                    icon={Building2}
                    title="Couldn't load your agencies"
                    description={agencies.error.message}
                    action={
                        <Button variant="secondary" onClick={() => void agencies.refetch()}>
                            <RotateCw /> Retry
                        </Button>
                    }
                />
            ) : !agencies.data.length ? (
                <EmptyState
                    icon={Building2}
                    title="Run your group trips on TripMe"
                    description="Create your agency, add your guides, and give every traveller the meeting point, their guide and a live headcount on their phone."
                    action={
                        <Button onClick={() => setCreateOpen(true)}>
                            <Plus /> Create your agency
                        </Button>
                    }
                />
            ) : (
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {agencies.data.map((a) => (
                        <li key={a.id}>
                            <Link
                                to={Routes.agency.detail(a.id)}
                                className="flex h-full flex-col gap-1 rounded-lg border border-hairline p-4 outline-none transition-colors hover:bg-surface-soft focus-visible:ring-2 focus-visible:ring-primary"
                            >
                                <span className="flex items-center gap-2">
                                    <Building2 className="size-5 flex-none text-primary" />
                                    <span className="title-sm truncate">{a.name}</span>
                                </span>
                                <span className="text-[14px] text-muted-text">
                                    {getOrgRoleLabel(a.role)} · {a.trip_count} trip{a.trip_count === 1 ? "" : "s"} · {a.staff_count} on the team
                                </span>
                            </Link>
                        </li>
                    ))}
                </ul>
            )}

            <AgencyFormDialog open={createOpen} onOpenChange={setCreateOpen} onCreated={(a) => navigate(Routes.agency.detail(a.id))} />
        </>
    );
};

export default AgenciesPage;
