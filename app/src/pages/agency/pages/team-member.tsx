import { useState, type FC, type ReactNode } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { Briefcase, CalendarCheck, CalendarClock, History, Languages, LayoutList, Mail, Pencil, Phone, ShieldCheck, StickyNote, Trash2, UserMinus, Users, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Overline } from "@/components/ui/overline";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { ApiError } from "@/config/api/axios";
import { getOrgRoleLabel } from "@/config/constants/dropdowns/agencies/org-role-form.options";
import { useAgency, useRemoveStaff, useStaffMember } from "@/features/agencies/hooks/use-agencies";
import { OrgRoles, type StaffGroup, type TripStatus } from "@/features/agencies/interfaces/agencies.interfaces";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Routes } from "@/routes/routes";
import { useAuthStore } from "@/stores/auth";
import { PageSkeleton } from "../components/page-skeleton";
import { PageTitle } from "../components/page-title";
import { StaffEditDialog } from "../components/staff-edit-dialog";
import { TripStatusPill } from "../components/trip-status-pill";
import { formatTripDates } from "../utils/trip-dates";
import { useConsoleAgencyId } from "../layout/console-context";

const TABS = [
    { id: "overview", label: "Overview", icon: LayoutList },
    { id: "groups", label: "Groups & trips", icon: Users },
] as const;

const FILTERS: { id: TripStatus | "all"; label: string }[] = [
    { id: "all", label: "All" },
    { id: "ongoing", label: "Active" },
    { id: "upcoming", label: "Upcoming" },
    { id: "past", label: "Past" },
];

const Card: FC<{ title: string; children: ReactNode }> = ({ title, children }) => (
    <section aria-label={title} className="rounded-lg border border-hairline p-4">
        <Overline className="mb-3">{title}</Overline>
        <div className="flex flex-col gap-2.5">{children}</div>
    </section>
);

/** A labelled value with an icon; a dash when empty. */
const Row: FC<{ icon: LucideIcon; label: string; children?: ReactNode }> = ({ icon: Icon, label, children }) => (
    <div className="flex items-start gap-3 text-[15px]">
        <Icon className="mt-0.5 size-4 flex-none text-muted-text" aria-hidden />
        <div className="min-w-0 flex-1">
            <div className="text-[12px] text-muted-text">{label}</div>
            <div>{children || <span className="text-muted-text">—</span>}</div>
        </div>
    </div>
);

const Stat: FC<{ icon: LucideIcon; label: string; value: number; tone?: "live" }> = ({ icon: Icon, label, value, tone }) => (
    <div className="flex items-center gap-3 rounded-lg border border-hairline p-3.5">
        <span className={cn("grid size-9 flex-none place-items-center rounded-full", tone === "live" && value > 0 ? "bg-success/15 text-success" : "bg-surface-card text-muted-text")}>
            <Icon className="size-[18px]" />
        </span>
        <div>
            <div className="text-[22px] font-semibold leading-none">{value}</div>
            <div className="mt-1 text-[13px] text-muted-text">{label}</div>
        </div>
    </div>
);

/** One team member: their profile (editable), what they're running now, and every group they lead across the agency's trips. */
const TeamMemberPage: FC = () => {
    const agencyId = useConsoleAgencyId();
    const { userId = "" } = useParams();
    const navigate = useNavigate();
    const me = useAuthStore((s) => s.user?.id);
    const agency = useAgency(agencyId);
    const member = useStaffMember(agencyId, userId);
    const remove = useRemoveStaff();
    const [tab, setTab] = useState("overview");
    const [filter, setFilter] = useState<TripStatus | "all">("all");
    const [editOpen, setEditOpen] = useState(false);
    const [confirm, setConfirm] = useState(false);
    usePageMetadata({ title: member.data?.name ?? "Team member" });

    if (member.isPending) return <PageSkeleton />;
    if (!member.data) {
        if (member.error instanceof ApiError && member.error.status === 404) return <Navigate to={Routes.console.team} replace />;
        return <EmptyState icon={Users} title="Couldn't open this team member" description={member.error?.message} action={<Button onClick={() => void member.refetch()}>Retry</Button>} />;
    }
    const m = member.data;
    const isOwner = agency.data?.role === OrgRoles.OWNER;
    const self = m.user_id === me;
    const groups = filter === "all" ? m.groups : m.groups.filter((g) => g.trip.status === filter);

    return (
        <>
            <PageTitle
                title={m.name}
                back={{ to: Routes.console.team, label: "Team" }}
                subtitle={`${getOrgRoleLabel(m.role)}${m.job_title ? ` · ${m.job_title}` : ""} · on the team since ${formatDate(new Date(m.joined_at), { month: "short", year: "numeric" })}`}
                actions={
                    <>
                        {m.can_edit && (
                            <Button variant="secondary" onClick={() => setEditOpen(true)}>
                                <Pencil /> Edit
                            </Button>
                        )}
                        {isOwner && !self && (
                            <Button variant="secondary" size="icon" aria-label={`Remove ${m.name}`} onClick={() => setConfirm(true)}>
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
                            {x.id === "groups" && <span className="text-muted-text">· {m.groups.length}</span>}
                            {x.id === "groups" && m.stats.ongoing > 0 && <span className="size-2 rounded-full bg-success" aria-label="Active now" />}
                        </TabsTrigger>
                    ))}
                </TabsList>

                <TabsContent value="overview" className="mt-0">
                    <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                        <Stat icon={CalendarCheck} label="Active now" value={m.stats.ongoing} tone="live" />
                        <Stat icon={CalendarClock} label="Upcoming" value={m.stats.upcoming} />
                        <Stat icon={History} label="Past" value={m.stats.past} />
                        <Stat icon={Users} label="Travellers led" value={m.stats.travellers} />
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                        <Card title="Contact">
                            <Row icon={Mail} label="Email">
                                <a href={`mailto:${m.email}`} className="break-all hover:underline">
                                    {m.email}
                                </a>
                            </Row>
                            <Row icon={Phone} label="Phone">
                                {m.phone && (
                                    <a href={`tel:${m.phone}`} className="hover:underline">
                                        {m.phone}
                                    </a>
                                )}
                            </Row>
                        </Card>
                        <Card title="Role">
                            <Row icon={ShieldCheck} label="Access">
                                {getOrgRoleLabel(m.role)}
                            </Row>
                            <Row icon={Briefcase} label="Job title">
                                {m.job_title}
                            </Row>
                            <Row icon={Languages} label="Languages">
                                {m.languages}
                            </Row>
                        </Card>
                        {isOwner && (
                            <div className="md:col-span-2">
                                <Card title="Private notes (owners only)">
                                    <Row icon={StickyNote} label="Notes">
                                        {m.notes && <span className="whitespace-pre-wrap">{m.notes}</span>}
                                    </Row>
                                </Card>
                            </div>
                        )}
                    </div>
                </TabsContent>

                <TabsContent value="groups" className="mt-0">
                    <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Filter groups">
                        {FILTERS.map((f) => {
                            const n = f.id === "all" ? m.groups.length : m.groups.filter((g) => g.trip.status === f.id).length;
                            return (
                                <Button
                                    key={f.id}
                                    size="sm"
                                    variant={filter === f.id ? "default" : "secondary"}
                                    className="rounded-full"
                                    aria-pressed={filter === f.id}
                                    onClick={() => setFilter(f.id)}
                                >
                                    {f.label} · {n}
                                </Button>
                            );
                        })}
                    </div>
                    {groups.length ? (
                        <ul className="flex flex-col divide-y divide-hairline rounded-lg border border-hairline">
                            {groups.map((g) => (
                                <GroupRow key={g.group_id} group={g} />
                            ))}
                        </ul>
                    ) : (
                        <p className="rounded-lg border border-dashed border-hairline p-4 text-[15px] text-muted-text">
                            {m.groups.length ? "No groups in this view." : `${m.name.split(" ")[0]} doesn't lead any groups yet. Add them to a group from the trip's Groups tab.`}
                        </p>
                    )}
                    {m.stats.trips > 0 && (
                        <p className="mt-3 text-[13px] text-muted-text">
                            {m.groups.length} group{m.groups.length === 1 ? "" : "s"} across {m.stats.trips} trip{m.stats.trips === 1 ? "" : "s"}.
                        </p>
                    )}
                </TabsContent>
            </Tabs>

            {m.can_edit && <StaffEditDialog open={editOpen} onOpenChange={setEditOpen} agencyId={agencyId} member={m} isOwner={isOwner} />}
            <ConfirmationDialog
                isOpen={confirm}
                onClose={() => setConfirm(false)}
                title={`Remove ${m.name}?`}
                description="They lose access to the agency's trips and leave the groups they lead."
                confirmText="Remove"
                variant="destructive"
                isLoading={remove.isPending}
                onConfirm={() => remove.mutate({ id: agencyId, userId: m.user_id }, { onSuccess: () => navigate(Routes.console.team, { replace: true }) })}
            />
        </>
    );
};

const GroupRow: FC<{ group: StaffGroup }> = ({ group: g }) => (
    <li>
        <Link to={Routes.console.trip(g.trip.id)} className="flex items-center gap-3 p-3 hover:bg-surface-soft">
            <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">
                    {g.trip.name} <span className="font-normal text-muted-text">/ {g.group_name}</span>
                </div>
                <div className="truncate text-[13px] text-muted-text">
                    {formatTripDates(g.trip.starts_on, g.trip.ends_on)} · {g.traveller_count} traveller{g.traveller_count === 1 ? "" : "s"}
                </div>
            </div>
            <TripStatusPill status={g.trip.status} />
        </Link>
    </li>
);

export default TeamMemberPage;
