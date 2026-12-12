import { useState, type FC } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { CalendarPlus, Copy, LogOut, Map as MapIcon, MoreHorizontal, Pencil, Trash2, UserMinus, UserPlus, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Overline } from "@/components/ui/overline";
import { Segmented } from "@/components/ui/segmented";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ApiError } from "@/config/api/axios";
import { useAgency, useDeleteAgency, useRemoveStaff, useRevokeStaffInvite, useTrips, useUpdateStaff } from "@/features/agencies/hooks/use-agencies";
import { OrgRoles, type AgencyInvite, type AgencyStaff, type OrgRole, type TripFilter } from "@/features/agencies/interfaces/agencies.interfaces";
import { getOrgRoleLabel, OrgRoleFormOptions } from "@/config/constants/dropdowns/agencies/org-role-form.options";
import { TripStatusFilterOptions } from "@/config/constants/dropdowns/agencies/trip-status-filter.options";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { useAuthStore } from "@/stores/auth";
import { Routes } from "@/routes/routes";
import { formatAgo } from "@/lib/format";
import { copyInviteLink } from "@/pages/groups/utils/share";
import { AgencyFormDialog } from "../components/agency-form-dialog";
import { PageSkeleton } from "../components/page-skeleton";
import { PageTitle } from "../components/page-title";
import { StaffDialog } from "../components/staff-dialog";
import { TripFormDialog } from "../components/trip-form-dialog";
import { TripStatusPill } from "../components/trip-status-pill";
import { formatTripDates } from "../utils/trip-dates";

type Confirm = { kind: "delete" } | { kind: "remove"; staff: AgencyStaff } | { kind: "leave" } | { kind: "revoke"; invite: AgencyInvite };

/** One agency: its trips (by status) and its team. Owners create trips and manage the team. */
const AgencyPage: FC = () => {
    const { agencyId = "" } = useParams();
    const navigate = useNavigate();
    const me = useAuthStore((s) => s.user?.id);
    const agency = useAgency(agencyId);
    const [when, setWhen] = useState<TripFilter>("all");
    const trips = useTrips(agencyId, when);
    usePageMetadata({ title: agency.data?.name ?? "Agency" });

    const updateStaff = useUpdateStaff();
    const removeStaff = useRemoveStaff();
    const revokeInvite = useRevokeStaffInvite();
    const deleteAgency = useDeleteAgency();
    const [renameOpen, setRenameOpen] = useState(false);
    const [staffOpen, setStaffOpen] = useState(false);
    const [tripOpen, setTripOpen] = useState(false);
    const [confirm, setConfirm] = useState<Confirm | null>(null);

    if (agency.isPending) return <PageSkeleton />;
    if (!agency.data) {
        if (agency.error instanceof ApiError && agency.error.status === 404) return <Navigate to={Routes.agency.root} replace />;
        return <EmptyState icon={Users} title="Couldn't open this agency" description={agency.error?.message} action={<Button onClick={() => void agency.refetch()}>Retry</Button>} />;
    }

    const a = agency.data;
    const isOwner = a.role === OrgRoles.OWNER;

    return (
        <>
            <PageTitle
                title={a.name}
                back={{ to: Routes.agency.root, label: "Agencies" }}
                subtitle={`You're ${isOwner ? "an owner" : "a guide"} · ${a.staff_count} on the team`}
                actions={
                    <>
                        {isOwner && (
                            <Button onClick={() => setTripOpen(true)}>
                                <CalendarPlus /> New trip
                            </Button>
                        )}
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="secondary" size="icon" aria-label="Agency actions">
                                    <MoreHorizontal />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-52">
                                {isOwner && (
                                    <DropdownMenuItem onSelect={() => setRenameOpen(true)}>
                                        <Pencil /> Rename agency
                                    </DropdownMenuItem>
                                )}
                                <DropdownMenuItem onSelect={() => setConfirm({ kind: "leave" })}>
                                    <LogOut /> Leave agency
                                </DropdownMenuItem>
                                {isOwner && (
                                    <>
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem className="text-error focus:text-error" onSelect={() => setConfirm({ kind: "delete" })}>
                                            <Trash2 /> Delete agency
                                        </DropdownMenuItem>
                                    </>
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </>
                }
            />

            <section aria-label="Trips">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                    <Overline>
                        <MapIcon /> Trips
                    </Overline>
                    <Segmented<TripFilter> label="Show trips" size="sm" value={when} onChange={setWhen} options={TripStatusFilterOptions.map((o) => ({ value: o.id, label: o.label }))} />
                </div>
                {trips.isPending ? (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {Array.from({ length: 3 }).map((_, i) => (
                            <Skeleton key={i} className="h-28 w-full rounded-lg" />
                        ))}
                    </div>
                ) : trips.isError ? (
                    <EmptyState icon={MapIcon} title="Couldn't load the trips" description={trips.error.message} action={<Button onClick={() => void trips.refetch()}>Retry</Button>} />
                ) : !trips.data.data.length ? (
                    <EmptyState
                        icon={MapIcon}
                        title={when === "all" ? "No trips yet" : "No trips here"}
                        description={isOwner ? "Create a trip, split the travellers into groups, and invite them." : "Trips your agency creates show up here."}
                        action={
                            isOwner && when === "all" ? (
                                <Button onClick={() => setTripOpen(true)}>
                                    <CalendarPlus /> New trip
                                </Button>
                            ) : undefined
                        }
                    />
                ) : (
                    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {trips.data.data.map((t) => (
                            <li key={t.id}>
                                <Link
                                    to={Routes.agency.trip(t.id)}
                                    className="flex h-full flex-col gap-1.5 rounded-lg border border-hairline p-4 outline-none transition-colors hover:bg-surface-soft focus-visible:ring-2 focus-visible:ring-primary"
                                >
                                    <span className="flex items-start justify-between gap-2">
                                        <span className="title-sm min-w-0 truncate">{t.name}</span>
                                        <TripStatusPill status={t.status} />
                                    </span>
                                    <span className="text-[14px] text-muted-text">{formatTripDates(t.starts_on, t.ends_on)}</span>
                                    <span className="text-[14px] text-muted-text">
                                        {t.group_count} group{t.group_count === 1 ? "" : "s"} · {t.traveller_count} traveller{t.traveller_count === 1 ? "" : "s"}
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            <section aria-label="Team" className="mt-10">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                    <Overline>
                        <Users /> Team
                    </Overline>
                    {isOwner && (
                        <Button variant="secondary" size="sm" onClick={() => setStaffOpen(true)}>
                            <UserPlus /> Add to team
                        </Button>
                    )}
                </div>
                <div className="overflow-x-auto rounded-lg border border-hairline">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Name</TableHead>
                                <TableHead>Email</TableHead>
                                <TableHead>Role</TableHead>
                                <TableHead className="text-right">
                                    <span className="sr-only">Actions</span>
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {a.staff.map((s) => {
                                const self = s.user_id === me;
                                return (
                                    <TableRow key={s.user_id}>
                                        <TableCell className="font-medium">
                                            {s.name}
                                            {self && <span className="font-normal text-muted-text"> (you)</span>}
                                        </TableCell>
                                        <TableCell className="text-muted-text">{s.email}</TableCell>
                                        <TableCell>
                                            {isOwner ? (
                                                <Select value={s.role} onValueChange={(role) => updateStaff.mutate({ id: a.id, userId: s.user_id, role: role as OrgRole })}>
                                                    <SelectTrigger aria-label={`Role of ${s.name}`} className="h-9 w-[130px]">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {OrgRoleFormOptions.map((o) => (
                                                            <SelectItem key={o.id} value={o.id}>
                                                                {o.label}
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            ) : (
                                                getOrgRoleLabel(s.role)
                                            )}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            {isOwner && !self && (
                                                <Button variant="ghost" size="icon-sm" aria-label={`Remove ${s.name}`} onClick={() => setConfirm({ kind: "remove", staff: s })}>
                                                    <UserMinus />
                                                </Button>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                );
                            })}
                            {a.invites.map((i) => (
                                <TableRow key={i.id}>
                                    <TableCell>
                                        <span className="font-medium text-muted-text">Invited</span>
                                        <span className="block text-[13px] text-muted-text">No account yet · sent {formatAgo(i.created_at)}</span>
                                    </TableCell>
                                    <TableCell className="text-muted-text">{i.email}</TableCell>
                                    <TableCell className="text-muted-text">{getOrgRoleLabel(i.role)}</TableCell>
                                    <TableCell className="whitespace-nowrap text-right">
                                        <Button variant="ghost" size="icon-sm" aria-label={`Copy the invite link for ${i.email}`} title="Copy the invite link" onClick={() => void copyInviteLink(i.invite_url)}>
                                            <Copy />
                                        </Button>
                                        <Button variant="ghost" size="icon-sm" aria-label={`Cancel the invite to ${i.email}`} title="Cancel the invite" onClick={() => setConfirm({ kind: "revoke", invite: i })}>
                                            <X />
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            </section>

            <AgencyFormDialog open={renameOpen} onOpenChange={setRenameOpen} agency={a} />
            <StaffDialog open={staffOpen} onOpenChange={setStaffOpen} agencyId={a.id} />
            <TripFormDialog open={tripOpen} onOpenChange={setTripOpen} agencyId={a.id} onCreated={(t) => navigate(Routes.agency.trip(t.id))} />
            <ConfirmationDialog
                isOpen={confirm?.kind === "remove"}
                onClose={() => setConfirm(null)}
                title={confirm?.kind === "remove" ? `Remove ${confirm.staff.name}?` : "Remove?"}
                description="They lose access to the agency's trips and leave the groups they lead."
                confirmText="Remove"
                variant="destructive"
                isLoading={removeStaff.isPending}
                onConfirm={() => confirm?.kind === "remove" && removeStaff.mutate({ id: a.id, userId: confirm.staff.user_id }, { onSuccess: () => setConfirm(null) })}
            />
            <ConfirmationDialog
                isOpen={confirm?.kind === "revoke"}
                onClose={() => setConfirm(null)}
                title="Cancel this invite?"
                description={confirm?.kind === "revoke" ? `The invite link sent to ${confirm.invite.email} stops working. You can invite them again later.` : ""}
                confirmText="Cancel invite"
                cancelText="Keep"
                variant="destructive"
                isLoading={revokeInvite.isPending}
                onConfirm={() => confirm?.kind === "revoke" && revokeInvite.mutate({ id: a.id, inviteId: confirm.invite.id }, { onSuccess: () => setConfirm(null) })}
            />
            <ConfirmationDialog
                isOpen={confirm?.kind === "leave"}
                onClose={() => setConfirm(null)}
                title={`Leave ${a.name}?`}
                description="You lose access to its trips and leave the groups you lead. An owner can add you again."
                confirmText="Leave"
                variant="destructive"
                isLoading={removeStaff.isPending}
                onConfirm={() => me && removeStaff.mutate({ id: a.id, userId: me }, { onSuccess: () => navigate(Routes.agency.root, { replace: true }) })}
            />
            <ConfirmationDialog
                isOpen={confirm?.kind === "delete"}
                onClose={() => setConfirm(null)}
                title={`Delete ${a.name}?`}
                description="All its trips and groups are deleted, and travellers stop sharing their location through them. This can't be undone."
                confirmText="Delete agency"
                variant="destructive"
                isLoading={deleteAgency.isPending}
                onConfirm={() => deleteAgency.mutate(a.id, { onSuccess: () => navigate(Routes.agency.root, { replace: true }) })}
            />
        </>
    );
};

export default AgencyPage;
