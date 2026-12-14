import { useEffect, useMemo, useRef, useState, type FC } from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { CalendarDays, Megaphone, MoreHorizontal, Pencil, Plus, ShieldAlert, Sparkles, Star, Trash2, Users } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ApiError } from "@/config/api/axios";
import { useActiveAgency, useAgency, useDeleteTrip, useSwitchAgency, useTrip } from "@/features/agencies/hooks/use-agencies";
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
import { KnowledgeList } from "../components/knowledge-list";
import { AnnouncementsTab } from "../components/trip/announcements-tab";
import { ItineraryTab } from "../components/trip/itinerary-tab";
import { RecapTab } from "../components/trip/recap-tab";
import { SafetyTab } from "../components/trip/safety-tab";
import { useConsoleAgencyId } from "../layout/console-context";

const TABS = [
    { id: "groups", label: "Groups", icon: Users },
    { id: "itinerary", label: "Itinerary", icon: CalendarDays },
    { id: "announcements", label: "Announcements", icon: Megaphone },
    { id: "safety", label: "Safety", icon: ShieldAlert },
    { id: "guide", label: "AI notes", icon: Sparkles },
    { id: "recap", label: "Recap", icon: Star },
] as const;
type Tab = (typeof TABS)[number]["id"];

/** One trip, in tabs: groups (travellers, headcount, invites), itinerary, announcements, safety, AI notes and the recap. */
const TripPage: FC = () => {
    const agencyId = useConsoleAgencyId();
    const { tripId = "" } = useParams();
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const tab: Tab = TABS.some((t) => t.id === params.get("tab")) ? (params.get("tab") as Tab) : "groups";
    const setTab = (t: string) => setParams(t === "groups" ? {} : { tab: t }, { replace: true });
    const trip = useTrip(tripId);
    // On a phone the tab strip scrolls: keep the open tab in view (e.g. a link straight to ?tab=safety).
    const strip = useRef<HTMLDivElement>(null);
    const loaded = !!trip.data;
    useEffect(() => {
        strip.current?.querySelector<HTMLElement>('[data-state="active"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }, [tab, loaded]);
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

    // Open a trip in its own agency: switch the console when the trip belongs to another of mine.
    const { agencies } = useActiveAgency();
    const switchAgency = useSwitchAgency();
    const tripAgency = trip.data?.organization.id;
    useEffect(() => {
        if (tripAgency && tripAgency !== agencyId && agencies.some((x) => x.id === tripAgency)) switchAgency(tripAgency);
    }, [tripAgency, agencyId, agencies, switchAgency]);

    if (trip.isPending) return <PageSkeleton />;
    if (!trip.data) {
        if (trip.error instanceof ApiError && trip.error.status === 404) return <Navigate to={Routes.console.root} replace />;
        return <EmptyState icon={Users} title="Couldn't open this trip" description={trip.error?.message} action={<Button onClick={() => void trip.refetch()}>Retry</Button>} />;
    }

    const t = trip.data;
    // A trip of another of my agencies (a link, a notification): the effect above switches the console to it.
    if (t.organization.id !== agencyId && agencies.some((x) => x.id === t.organization.id)) return <PageSkeleton />;
    const current = groups.find((g) => g.id === selected) ?? null;
    const addGroup = () => setGroupDialog({ open: true, group: null });

    return (
        <>
            <PageTitle
                title={t.name}
                back={{ to: Routes.console.trips, label: "Trips" }}
                subtitle={
                    <span className="flex flex-wrap items-center gap-2">
                        <TripStatusPill status={t.status} />
                        {formatTripDates(t.starts_on, t.ends_on)} · {t.traveller_count} traveller{t.traveller_count === 1 ? "" : "s"}
                    </span>
                }
                actions={
                    isOwner && (
                        <>
                            {tab === "groups" && (
                                <Button variant="secondary" onClick={addGroup}>
                                    <Plus /> Add group
                                </Button>
                            )}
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
            {t.description && <p className="-mt-2 mb-5 max-w-3xl whitespace-pre-wrap text-[15px] text-muted-text">{t.description}</p>}

            <Tabs value={tab} onValueChange={setTab}>
                <div ref={strip} className="-mx-4 mb-5 no-scrollbar overflow-x-auto px-4 md:mx-0 md:px-0">
                    <TabsList className="h-auto w-max gap-1 rounded-full bg-surface-card p-1">
                        {TABS.map((x) => (
                            <TabsTrigger key={x.id} value={x.id} className="gap-1.5 rounded-full px-3.5 py-1.5 text-[14px] data-[state=active]:bg-canvas">
                                <x.icon className="size-4" /> {x.label}
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </div>
                <TabsContent value="groups">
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
                            <nav aria-label="Groups" className="no-scrollbar flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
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
                </TabsContent>
                <TabsContent value="itinerary">
                    <ItineraryTab trip={t} />
                </TabsContent>
                <TabsContent value="announcements">
                    <AnnouncementsTab trip={t} />
                </TabsContent>
                <TabsContent value="safety">
                    <SafetyTab trip={t} />
                </TabsContent>
                <TabsContent value="guide">
                    <p className="mb-4 max-w-2xl text-[15px] text-muted-text">
                        What this trip's travellers' AI guide knows besides the itinerary and announcements: the hotel's breakfast hours, what to bring on the boat day. They come before the agency-wide notes.
                    </p>
                    <KnowledgeList agencyId={t.organization.id} tripId={t.id} />
                </TabsContent>
                <TabsContent value="recap">
                    <RecapTab trip={t} />
                </TabsContent>
            </Tabs>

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
                        onConfirm={() => deleteTrip.mutate(t.id, { onSuccess: () => navigate(Routes.console.trips, { replace: true }) })}
                    />
                </>
            )}
        </>
    );
};

export default TripPage;
