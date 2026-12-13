import type { FC } from "react";
import { Link, useParams } from "react-router-dom";
import { Bell, CalendarClock, ChevronRight, Map as MapIcon, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Overline } from "@/components/ui/overline";
import { Skeleton } from "@/components/ui/skeleton";
import { useAgency } from "@/features/agencies/hooks/use-agencies";
import { useOverview } from "@/features/agency-workspace/hooks/use-workspace";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { Routes } from "@/routes/routes";
import { formatAgo } from "@/lib/format";
import { AlertCard } from "../components/alert-card";
import { PageTitle } from "../components/page-title";
import { StatTile } from "../components/stat-tile";
import { TripCard } from "../components/trip-card";
import { TripGroupCheck } from "../components/trip-group-panel";
import { formatMeetTime } from "../utils/meet-time";

/** What needs attention today, and the season in numbers. */
const OverviewPage: FC = () => {
    const { agencyId = "" } = useParams();
    const agency = useAgency(agencyId);
    const overview = useOverview(agencyId);
    usePageMetadata({ title: agency.data?.name ?? "Overview" });

    if (overview.isPending)
        return (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {Array.from({ length: 8 }).map((_, i) => (
                    <Skeleton key={i} className="h-24 rounded-lg" />
                ))}
            </div>
        );
    if (overview.isError) return <EmptyState icon={MapIcon} title="Couldn't load the overview" description={overview.error.message} action={<Button onClick={() => void overview.refetch()}>Retry</Button>} />;

    const o = overview.data;
    const c = o.counts;
    return (
        <>
            <PageTitle title={agency.data?.name ?? "Overview"} subtitle={`Good ${new Date().getHours() < 12 ? "morning" : new Date().getHours() < 18 ? "afternoon" : "evening"} — here's today.`} />

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatTile label="On a trip now" value={c.trips_ongoing} hint={`${c.trips_upcoming} upcoming`} to={Routes.agency.trips(agencyId)} />
                <StatTile label="Open alerts" value={c.open_alerts} tone="alert" to={Routes.agency.alerts(agencyId)} />
                <StatTile label="Customers" value={c.customers} hint={`${c.repeat_customers} came back`} to={Routes.agency.customers(agencyId)} />
                <StatTile label="Travellers this year" value={c.travellers_season} hint={`${c.pending_invites} invites open`} />
            </div>

            <div className="mt-8 grid gap-8 lg:grid-cols-2">
                <section aria-label="Alerts">
                    <SectionHead icon={<Bell />} title="Needs attention" to={Routes.agency.alerts(agencyId)} />
                    {o.alerts.length ? (
                        <div className="flex flex-col gap-3">
                            {o.alerts.map((a) => (
                                <AlertCard key={a.id} alert={a} agencyId={agencyId} />
                            ))}
                        </div>
                    ) : (
                        <p className="rounded-lg border border-dashed border-hairline p-4 text-[15px] text-muted-text">All clear: no SOS, nobody astray, no rain on the plan.</p>
                    )}
                </section>

                <section aria-label="Meetings today">
                    <SectionHead icon={<CalendarClock />} title="Meeting points today" />
                    {o.meetings.length ? (
                        <ul className="flex flex-col divide-y divide-hairline rounded-lg border border-hairline">
                            {o.meetings.map((m) => (
                                <li key={m.group_id}>
                                    <Link to={Routes.agency.agency_trip(agencyId, m.trip_id)} className="flex items-center gap-3 p-3 hover:bg-surface-soft">
                                        <div className="min-w-0 flex-1">
                                            <div className="truncate font-semibold">
                                                {m.meet_at ? `${formatMeetTime(m.meet_at)} · ` : ""}
                                                {m.meeting_point}
                                            </div>
                                            <div className="truncate text-[13px] text-muted-text">
                                                {m.trip_name} / {m.group_name}
                                            </div>
                                        </div>
                                        {m.total > 0 && <TripGroupCheck here={m.here} total={m.total} />}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="rounded-lg border border-dashed border-hairline p-4 text-[15px] text-muted-text">No meeting points set for today.</p>
                    )}

                    <div className="mt-8">
                        <SectionHead icon={<Store />} title="Booking requests" to={Routes.agency.partners(agencyId)} />
                        {o.requests.length ? (
                            <ul className="flex flex-col divide-y divide-hairline rounded-lg border border-hairline">
                                {o.requests.map((r) => (
                                    <li key={r.id} className="p-3">
                                        <div className="truncate font-semibold">{r.partner.name}</div>
                                        <div className="truncate text-[13px] text-muted-text">
                                            {r.traveller.name} · {r.trip.name} · {formatAgo(r.created_at)}
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="rounded-lg border border-dashed border-hairline p-4 text-[15px] text-muted-text">No requests waiting.</p>
                        )}
                    </div>
                </section>
            </div>

            <section aria-label="Trips this week" className="mt-8">
                <SectionHead icon={<MapIcon />} title="Running and starting this week" to={Routes.agency.trips(agencyId)} />
                {o.trips.length ? (
                    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {o.trips.map((t) => (
                            <li key={t.id}>
                                <TripCard agencyId={agencyId} trip={t} />
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="rounded-lg border border-dashed border-hairline p-4 text-[15px] text-muted-text">No trips running or starting this week.</p>
                )}
            </section>
        </>
    );
};

const SectionHead: FC<{ icon: React.ReactNode; title: string; to?: string }> = ({ icon, title, to }) => (
    <div className="mb-3 flex items-center justify-between gap-2">
        <Overline>
            {icon} {title}
        </Overline>
        {to && (
            <Link to={to} className="inline-flex items-center gap-0.5 text-[13px] font-medium text-muted-text hover:text-ink">
                See all <ChevronRight className="size-3.5" />
            </Link>
        )}
    </div>
);

export default OverviewPage;
