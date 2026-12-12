import { useEffect, useMemo, useState, type FC } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { MoreHorizontal, Pencil, Plus, Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ApiError } from "@/config/api/axios";
import { useAgency, useDeleteTrip, useTrip } from "@/features/agencies/hooks/use-agencies";
import { OrgRoles, type TripGroup } from "@/features/agencies/interfaces/agencies.interfaces";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { cn } from "@/lib/utils";
import { Routes } from "@/routes/routes";
import { PageSkeleton } from "../components/page-skeleton";
import { PageTitle } from "../components/page-title";
import { TripFormDialog } from "../components/trip-form-dialog";
import { TripGroupDialog } from "../components/trip-group-dialog";
import { TripGroupCheck, TripGroupPanel } from "../components/trip-group-panel";
import { TripStatusPill } from "../components/trip-status-pill";
import { formatTripDates } from "../utils/trip-dates";

/** One trip: its groups on the left, the selected group's travellers, headcount and invites on the right. */
const TripPage: FC = () => {
    const { tripId = "" } = useParams();
    const navigate = useNavigate();
    const trip = useTrip(tripId);
    const isOwner = trip.data?.role === OrgRoles.OWNER;
    // The team, to pick guides (owners only manage groups).
    const agency = useAgency(isOwner ? trip.data!.organization.id : "");
    usePageMetadata({ title: trip.data?.name ?? "Trip" });

    const deleteTrip = useDeleteTrip();
    const [selected, setSelected] = useState<string | null>(null);
    const [editOpen, setEditOpen] = useState(false);
    const [groupDialog, setGroupDialog] = useState<{ open: boolean; group: TripGroup | null }>({ open: false, group: null });
    const [confirmDelete, setConfirmDelete] = useState(false);

    // Keep a valid selection: the first group, or none.
    const groups = useMemo(() => trip.data?.groups ?? [], [trip.data]);
    useEffect(() => {
        if (!groups.length) setSelected(null);
        else if (!selected || !groups.some((g) => g.id === selected)) setSelected(groups[0].id);
    }, [groups, selected]);

    if (trip.isPending) return <PageSkeleton />;
    if (!trip.data) {
        if (trip.error instanceof ApiError && trip.error.status === 404) return <Navigate to={Routes.agency.root} replace />;
        return <EmptyState icon={Users} title="Couldn't open this trip" description={trip.error?.message} action={<Button onClick={() => void trip.refetch()}>Retry</Button>} />;
    }

    const t = trip.data;
    const current = groups.find((g) => g.id === selected) ?? null;
    const addGroup = () => setGroupDialog({ open: true, group: null });

    return (
        <>
            <PageTitle
                title={t.name}
                back={{ to: Routes.agency.detail(t.organization.id), label: t.organization.name }}
                subtitle={
                    <span className="flex flex-wrap items-center gap-2">
                        <TripStatusPill status={t.status} />
                        {formatTripDates(t.starts_on, t.ends_on)} · {t.traveller_count} traveller{t.traveller_count === 1 ? "" : "s"}
                    </span>
                }
                actions={
                    isOwner && (
                        <>
                            <Button variant="secondary" onClick={addGroup}>
                                <Plus /> Add group
                            </Button>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="secondary" size="icon" aria-label="Trip actions">
                                        <MoreHorizontal />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-48">
                                    <DropdownMenuItem onSelect={() => setEditOpen(true)}>
                                        <Pencil /> Edit trip
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem className="text-error focus:text-error" onSelect={() => setConfirmDelete(true)}>
                                        <Trash2 /> Delete trip
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </>
                    )
                }
            />

            {!groups.length ? (
                <EmptyState
                    icon={Users}
                    title="No groups yet"
                    description={isOwner ? "Add a group per coach or guide, then invite the travellers into it." : "The agency owner adds this trip's groups."}
                    action={
                        isOwner ? (
                            <Button onClick={addGroup}>
                                <Plus /> Add group
                            </Button>
                        ) : undefined
                    }
                />
            ) : (
                <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
                    <nav aria-label="Groups" className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
                        {groups.map((g) => (
                            <button
                                key={g.id}
                                type="button"
                                aria-current={g.id === selected ? "true" : undefined}
                                onClick={() => setSelected(g.id)}
                                className={cn(
                                    "flex min-w-[200px] flex-col gap-0.5 rounded-lg border p-3 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary lg:min-w-0",
                                    g.id === selected ? "border-primary bg-primary-soft/40" : "border-hairline hover:bg-surface-soft",
                                )}
                            >
                                <span className="truncate font-semibold">{g.name}</span>
                                <span className="truncate text-[13px] text-muted-text">{g.guides.length ? g.guides.map((x) => x.name).join(", ") : "No guide"}</span>
                                <span className="flex flex-wrap items-center gap-x-2 text-[13px] text-muted-text">
                                    <span>
                                        {g.traveller_count} traveller{g.traveller_count === 1 ? "" : "s"}
                                    </span>
                                    {g.pending_invites > 0 && <span>· {g.pending_invites} invited</span>}
                                </span>
                                {g.meeting_point && g.headcount.total > 0 && <TripGroupCheck here={g.headcount.here} total={g.headcount.total} />}
                            </button>
                        ))}
                    </nav>
                    {current && <TripGroupPanel key={current.id} tripId={t.id} group={current} canEdit={isOwner} onEdit={() => setGroupDialog({ open: true, group: current })} />}
                </div>
            )}

            {isOwner && (
                <>
                    <TripFormDialog open={editOpen} onOpenChange={setEditOpen} agencyId={t.organization.id} trip={t} />
                    <TripGroupDialog
                        open={groupDialog.open}
                        onOpenChange={(open) => setGroupDialog((s) => ({ ...s, open }))}
                        tripId={t.id}
                        staff={agency.data?.staff ?? []}
                        group={groupDialog.group}
                    />
                    <ConfirmationDialog
                        isOpen={confirmDelete}
                        onClose={() => setConfirmDelete(false)}
                        title={`Delete ${t.name}?`}
                        description="Its groups are deleted too, and travellers stop sharing their location through them. This can't be undone."
                        confirmText="Delete trip"
                        variant="destructive"
                        isLoading={deleteTrip.isPending}
                        onConfirm={() => deleteTrip.mutate(t.id, { onSuccess: () => navigate(Routes.agency.detail(t.organization.id), { replace: true }) })}
                    />
                </>
            )}
        </>
    );
};

export default TripPage;
