import { useState, type FC } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarPlus, Map as MapIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { useAgency, useTrips } from "@/features/agencies/hooks/use-agencies";
import { OrgRoles, type TripFilter } from "@/features/agencies/interfaces/agencies.interfaces";
import { TripStatusFilterOptions } from "@/config/constants/dropdowns/agencies/trip-status-filter.options";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { Routes } from "@/routes/routes";
import { PageTitle } from "../components/page-title";
import { TripCard } from "../components/trip-card";
import { TripFormDialog } from "../components/trip-form-dialog";
import { useConsoleAgencyId } from "../layout/console-context";

/** All the agency's trips, by status. Owners create trips. */
const TripsPage: FC = () => {
    const agencyId = useConsoleAgencyId();
    const navigate = useNavigate();
    const agency = useAgency(agencyId);
    const [when, setWhen] = useState<TripFilter>("all");
    const trips = useTrips(agencyId, when);
    const [tripOpen, setTripOpen] = useState(false);
    usePageMetadata({ title: "Trips" });
    const isOwner = agency.data?.role === OrgRoles.OWNER;

    return (
        <>
            <PageTitle
                title="Trips"
                subtitle="Each trip has groups (one per coach or guide), an itinerary, announcements and safety alerts."
                actions={
                    isOwner && (
                        <Button onClick={() => setTripOpen(true)}>
                            <CalendarPlus /> New trip
                        </Button>
                    )
                }
            />
            <Segmented<TripFilter> className="mb-4 w-fit" label="Show trips" size="sm" value={when} onChange={setWhen} options={TripStatusFilterOptions.map((o) => ({ value: o.id, label: o.label }))} />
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
                            <TripCard trip={t} />
                        </li>
                    ))}
                </ul>
            )}
            <TripFormDialog open={tripOpen} onOpenChange={setTripOpen} agencyId={agencyId} onCreated={(t) => navigate(Routes.console.trip(t.id))} />
        </>
    );
};

export default TripsPage;
