import { useState, type FC, type ReactNode } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { Cake, CalendarPlus, Contact, Flag, HeartPulse, Languages, LayoutList, Mail, Pencil, Phone, Plane, Tag, Trash2, type LucideIcon } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { cn } from "@/lib/utils";
import { Routes } from "@/routes/routes";
import { AddToTripDialog } from "../components/add-to-trip-dialog";
import { CustomerDialog } from "../components/customer-dialog";
import { PageSkeleton } from "../components/page-skeleton";
import { PageTitle } from "../components/page-title";
import { TripStatusPill } from "../components/trip-status-pill";
import { formatTripDates } from "../utils/trip-dates";
import { Tags } from "./customers";
import { useConsoleAgencyId } from "../layout/console-context";

const TABS = [
    { id: "overview", label: "Overview", icon: LayoutList },
    { id: "health", label: "Emergency & health", icon: HeartPulse },
    { id: "trips", label: "Trips", icon: Plane },
] as const;

const ageOf = (dob: string) => {
    const d = new Date(`${dob}T00:00:00`);
    const now = new Date();
    let age = now.getFullYear() - d.getFullYear();
    if (now.getMonth() < d.getMonth() || (now.getMonth() === d.getMonth() && now.getDate() < d.getDate())) age--;
    return age;
};

const Card: FC<{ title: string; tone?: "warning"; children: ReactNode }> = ({ title, tone, children }) => (
    <section aria-label={title} className={cn("rounded-lg border p-4", tone === "warning" ? "border-warning/50 bg-warning/5" : "border-hairline")}>
        <Overline className="mb-3">{title}</Overline>
        <div className="flex flex-col gap-2.5">{children}</div>
    </section>
);

/** A labelled value with an icon; shows a dash when empty. */
const Row: FC<{ icon: LucideIcon; label: string; children?: ReactNode }> = ({ icon: Icon, label, children }) => (
    <div className="flex items-start gap-3 text-[15px]">
        <Icon className="mt-0.5 size-4 flex-none text-muted-text" aria-hidden />
        <div className="min-w-0 flex-1">
            <div className="text-[12px] text-muted-text">{label}</div>
            <div>{children || <span className="text-muted-text">—</span>}</div>
        </div>
    </div>
);

const Text: FC<{ value: string | null; empty: string }> = ({ value, empty }) =>
    value ? <p className="whitespace-pre-wrap text-[15px]">{value}</p> : <p className="text-[15px] text-muted-text">{empty}</p>;

/** One customer in tabs: overview (contact, about, notes), emergency and health details, and every trip with the agency. */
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
    const [tab, setTab] = useState("overview");
    usePageMetadata({ title: customer.data?.name ?? "Customer" });

    if (customer.isPending) return <PageSkeleton />;
    if (!customer.data) {
        if (customer.error instanceof ApiError && customer.error.status === 404) return <Navigate to={Routes.console.customers} replace />;
        return <EmptyState icon={Contact} title="Couldn't open this customer" description={customer.error?.message} action={<Button onClick={() => void customer.refetch()}>Retry</Button>} />;
    }
    const c = customer.data;
    const isOwner = agency.data?.role === OrgRoles.OWNER;
    // Emergency and health details: one record, shared with the traveller's own emergency card.
    const p = c.profile;
    const locked = c.profile_locked;
    const hasHealth = !!(p.emergency_contact_name || p.emergency_contact_phone || p.allergies || p.medications || p.dietary || p.medical_notes || p.blood_type || p.insurance_provider || p.insurance_policy || p.insurance_phone);
    const hasAlert = !!(p.allergies || p.medical_notes);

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

            <Tabs value={tab} onValueChange={setTab}>
                <TabsList className="mb-5 h-auto w-max max-w-full gap-1 overflow-x-auto rounded-full bg-surface-card p-1">
                    {TABS.map((x) => (
                        <TabsTrigger key={x.id} value={x.id} className="gap-1.5 rounded-full px-3.5 py-1.5 text-[14px] data-[state=active]:bg-canvas">
                            <x.icon className="size-4" /> {x.label}
                            {x.id === "trips" && <span className="text-muted-text">· {c.trips.length}</span>}
                            {x.id === "health" && hasAlert && <span className="size-2 rounded-full bg-warning" aria-label="Has allergies or medical notes" />}
                        </TabsTrigger>
                    ))}
                </TabsList>

                <TabsContent value="overview" className="mt-0">
                    <div className="grid gap-4 md:grid-cols-2">
                        <Card title="Contact">
                            <Row icon={Mail} label="Email">
                                {c.email && (
                                    <a href={`mailto:${c.email}`} className="break-all hover:underline">
                                        {c.email}
                                    </a>
                                )}
                            </Row>
                            <Row icon={Phone} label="Phone">
                                {c.phone && (
                                    <a href={`tel:${c.phone}`} className="hover:underline">
                                        {c.phone}
                                    </a>
                                )}
                            </Row>
                            <Row icon={Languages} label="Language">
                                {p.preferred_language}
                            </Row>
                        </Card>
                        <Card title="About">
                            <Row icon={Cake} label="Date of birth">
                                {p.date_of_birth && `${formatDate(new Date(`${p.date_of_birth}T00:00:00`), { day: "numeric", month: "long", year: "numeric" })} · ${ageOf(p.date_of_birth)} years old`}
                            </Row>
                            <Row icon={Flag} label="Nationality">
                                {p.nationality}
                            </Row>
                            <Row icon={Tag} label="Tags">
                                {c.tags.length > 0 && <Tags tags={c.tags} />}
                            </Row>
                        </Card>
                        <div className="md:col-span-2">
                            <Card title="Notes">
                                <p className="whitespace-pre-wrap text-[15px]">{c.notes || <span className="text-muted-text">No notes yet.</span>}</p>
                            </Card>
                        </div>
                    </div>
                </TabsContent>

                <TabsContent value="health" className="mt-0">
                    {locked ? (
                        <EmptyState
                            icon={HeartPulse}
                            title="Private until a trip is running"
                            description={`${c.name ?? "This customer"} has a TripMe account, so their emergency and health details are theirs. You can read them while one of your trips with them is running. You can still add or replace details.`}
                            action={
                                <Button onClick={() => setEditOpen(true)}>
                                    <Pencil /> Add details
                                </Button>
                            }
                        />
                    ) : !hasHealth ? (
                        <EmptyState
                            icon={HeartPulse}
                            title="No emergency or health details yet"
                            description="Add an emergency contact, allergies and dietary needs so guides have them when it matters."
                            action={
                                <Button onClick={() => setEditOpen(true)}>
                                    <Pencil /> Add details
                                </Button>
                            }
                        />
                    ) : (
                        <div className="grid gap-4 md:grid-cols-2">
                            <Card title="Emergency contact">
                                {p.emergency_contact_name || p.emergency_contact_phone ? (
                                    <div className="flex flex-wrap items-center gap-3">
                                        <div className="min-w-0 flex-1">
                                            <div className="font-semibold">{p.emergency_contact_name ?? "Unnamed contact"}</div>
                                            <div className="text-[13px] text-muted-text">{[p.emergency_contact_relation, p.emergency_contact_phone].filter(Boolean).join(" · ")}</div>
                                        </div>
                                        {p.emergency_contact_phone && (
                                            <Button size="sm" variant="secondary" asChild>
                                                <a href={`tel:${p.emergency_contact_phone}`}>
                                                    <Phone /> Call
                                                </a>
                                            </Button>
                                        )}
                                    </div>
                                ) : (
                                    <p className="text-[15px] text-muted-text">Not added.</p>
                                )}
                            </Card>
                            <Card title="Allergies" tone={p.allergies ? "warning" : undefined}>
                                <Text value={p.allergies} empty="None recorded." />
                            </Card>
                            <Card title="Medication">
                                <Text value={p.medications} empty="None recorded." />
                            </Card>
                            <Card title="Dietary needs">
                                <Text value={p.dietary} empty="None recorded." />
                            </Card>
                            <Card title="Medical and mobility notes" tone={p.medical_notes ? "warning" : undefined}>
                                <Text value={[p.blood_type && `Blood type ${p.blood_type}`, p.medical_notes].filter(Boolean).join("\n") || null} empty="None recorded." />
                            </Card>
                            <Card title="Travel insurance">
                                <Text value={[p.insurance_provider, p.insurance_policy && `Policy ${p.insurance_policy}`, p.insurance_phone].filter(Boolean).join("\n") || null} empty="Not added." />
                            </Card>
                        </div>
                    )}
                    <p className="mt-4 max-w-2xl text-[13px] text-muted-text">
                        The same record the traveller keeps as their emergency card in the app: what you save here appears there, and what they save appears here. With a TripMe account it stays private to them until one of your trips with them is running.
                    </p>
                </TabsContent>

                <TabsContent value="trips" className="mt-0">
                    <Overline className="mb-2">
                        {c.trip_count} travelled{c.invited_count ? `, ${c.invited_count} invited` : ""}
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
                </TabsContent>
            </Tabs>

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
