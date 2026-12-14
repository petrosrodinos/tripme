import { useState, type FC } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { CalendarPlus, Contact, Mail, Pencil, Phone, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Overline } from "@/components/ui/overline";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { ApiError } from "@/config/api/axios";
import { useAgency } from "@/features/agencies/hooks/use-agencies";
import { OrgRoles } from "@/features/agencies/interfaces/agencies.interfaces";
import { useCustomer, useDeleteCustomer } from "@/features/agency-workspace/hooks/use-workspace";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { formatDate } from "@/lib/format";
import { Routes } from "@/routes/routes";
import { AddToTripDialog } from "../components/add-to-trip-dialog";
import { CustomerDialog } from "../components/customer-dialog";
import { PageSkeleton } from "../components/page-skeleton";
import { PageTitle } from "../components/page-title";
import { TripStatusPill } from "../components/trip-status-pill";
import { formatTripDates } from "../utils/trip-dates";
import { Tags } from "./customers";
import { useConsoleAgencyId } from "../layout/console-context";

/** One customer: contact, notes and tags, every trip with the agency, and "invite to a trip". */
const CustomerPage: FC = () => {
    const agencyId = useConsoleAgencyId();
    const { customerId = "" } = useParams();
    const navigate = useNavigate();
    const agency = useAgency(agencyId);
    const customer = useCustomer(agencyId, customerId);
    const remove = useDeleteCustomer(agencyId);
    const [editOpen, setEditOpen] = useState(false);
    const [tripOpen, setTripOpen] = useState(false);
    const [confirm, setConfirm] = useState(false);
    usePageMetadata({ title: customer.data?.name ?? "Customer" });

    if (customer.isPending) return <PageSkeleton />;
    if (!customer.data) {
        if (customer.error instanceof ApiError && customer.error.status === 404) return <Navigate to={Routes.console.customers} replace />;
        return <EmptyState icon={Contact} title="Couldn't open this customer" description={customer.error?.message} action={<Button onClick={() => void customer.refetch()}>Retry</Button>} />;
    }
    const c = customer.data;
    const isOwner = agency.data?.role === OrgRoles.OWNER;

    return (
        <>
            <PageTitle
                title={c.name ?? c.email ?? c.phone ?? "Customer"}
                back={{ to: Routes.console.customers, label: "Customers" }}
                subtitle={`${c.has_account ? "Has a TripMe account" : "No TripMe account yet"} · customer since ${formatDate(new Date(c.created_at), { month: "short", year: "numeric" })}`}
                actions={
                    <>
                        <Button onClick={() => setTripOpen(true)}>
                            <CalendarPlus /> Invite to a trip
                        </Button>
                        <Button variant="secondary" onClick={() => setEditOpen(true)}>
                            <Pencil /> Edit
                        </Button>
                        {isOwner && (
                            <Button variant="secondary" size="icon" aria-label="Delete customer" onClick={() => setConfirm(true)}>
                                <Trash2 />
                            </Button>
                        )}
                    </>
                }
            />

            <div className="grid gap-8 lg:grid-cols-[320px_minmax(0,1fr)]">
                <section aria-label="Contact" className="flex flex-col gap-4">
                    <div className="flex flex-col gap-2 rounded-lg border border-hairline p-4">
                        {c.email && (
                            <a href={`mailto:${c.email}`} className="flex items-center gap-2 text-[15px] hover:underline">
                                <Mail className="size-4 text-muted-text" /> {c.email}
                            </a>
                        )}
                        {c.phone && (
                            <a href={`tel:${c.phone}`} className="flex items-center gap-2 text-[15px] hover:underline">
                                <Phone className="size-4 text-muted-text" /> {c.phone}
                            </a>
                        )}
                        <Tags tags={c.tags} className="mt-1" />
                    </div>
                    <div>
                        <Overline className="mb-2">Notes</Overline>
                        <p className="whitespace-pre-wrap rounded-lg border border-hairline p-4 text-[15px]">{c.notes || <span className="text-muted-text">No notes yet.</span>}</p>
                    </div>
                </section>
                <section aria-label="Trips">
                    <Overline className="mb-2">
                        Trips · {c.trip_count} travelled{c.invited_count ? `, ${c.invited_count} invited` : ""}
                    </Overline>
                    {c.trips.length ? (
                        <ul className="flex flex-col divide-y divide-hairline rounded-lg border border-hairline">
                            {c.trips.map((t) => (
                                <li key={`${t.trip_id}-${t.group_id}`}>
                                    <Link to={Routes.console.trip(t.trip_id)} className="flex items-center gap-3 p-3 hover:bg-surface-soft">
                                        <div className="min-w-0 flex-1">
                                            <div className="truncate font-semibold">{t.name}</div>
                                            <div className="truncate text-[13px] text-muted-text">
                                                {formatTripDates(t.starts_on, t.ends_on)} · {t.group_name} · {t.state === "joined" ? "joined" : "invited, hasn't joined"}
                                            </div>
                                        </div>
                                        <TripStatusPill status={t.status} />
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="rounded-lg border border-dashed border-hairline p-4 text-[15px] text-muted-text">Not on any trip yet.</p>
                    )}
                </section>
            </div>

            <CustomerDialog open={editOpen} onOpenChange={setEditOpen} agencyId={agencyId} customer={c} />
            <AddToTripDialog open={tripOpen} onOpenChange={setTripOpen} agencyId={agencyId} customer={c} />
            <ConfirmationDialog
                isOpen={confirm}
                onClose={() => setConfirm(false)}
                title={`Delete ${c.name ?? "this customer"}?`}
                description="Their contact details, notes and tags are deleted. They stay in the trips they joined, and come back here if you invite them again."
                confirmText="Delete"
                variant="destructive"
                isLoading={remove.isPending}
                onConfirm={() => remove.mutate(c.id, { onSuccess: () => navigate(Routes.console.customers, { replace: true }) })}
            />
        </>
    );
};

export default CustomerPage;
