import { useEffect, useState, type FC } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useTrip, useTrips } from "@/features/agencies/hooks/use-agencies";
import { useAddCustomerToTrip } from "@/features/agency-workspace/hooks/use-workspace";
import type { CustomerDetail } from "@/features/agency-workspace/interfaces/workspace.interfaces";
import { formatTripDates } from "../utils/trip-dates";

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    agencyId: string;
    customer: CustomerDetail;
}

/** Invite a customer into a group of an upcoming or running trip (the usual trip invite: email, text or app). */
export const AddToTripDialog: FC<Props> = ({ open, onOpenChange, agencyId, customer }) => {
    const upcoming = useTrips(agencyId, "upcoming");
    const ongoing = useTrips(agencyId, "ongoing");
    const [tripId, setTripId] = useState("");
    const [groupId, setGroupId] = useState("");
    const trip = useTrip(tripId);
    const add = useAddCustomerToTrip(agencyId);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (open) {
            setTripId("");
            setGroupId("");
            setError(null);
        }
    }, [open]);
    useEffect(() => {
        const groups = trip.data?.groups ?? [];
        setGroupId(groups.length === 1 ? groups[0].id : "");
    }, [trip.data?.id, trip.data?.groups]);

    const already = new Set(customer.trips.map((t) => t.trip_id));
    const trips = [...(ongoing.data?.data ?? []), ...(upcoming.data?.data ?? [])].filter((t) => !already.has(t.id));
    const groups = trip.data?.groups ?? [];

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Invite to a trip</DialogTitle>
                    <DialogDescription>
                        {customer.name ?? customer.email ?? customer.phone} gets the trip invite by {customer.email ? "email" : "text"}
                        {customer.has_account ? " and in the app" : ""}.
                    </DialogDescription>
                </DialogHeader>
                <div className="flex flex-col gap-4">
                    <div className="flex flex-col gap-1.5">
                        <Label>Trip</Label>
                        <Select value={tripId} onValueChange={setTripId}>
                            <SelectTrigger aria-label="Trip">
                                <SelectValue placeholder={trips.length ? "Pick a trip" : "No upcoming trips"} />
                            </SelectTrigger>
                            <SelectContent>
                                {trips.map((t) => (
                                    <SelectItem key={t.id} value={t.id}>
                                        {t.name} · {formatTripDates(t.starts_on, t.ends_on)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    {tripId && (
                        <div className="flex flex-col gap-1.5">
                            <Label>Group</Label>
                            <Select value={groupId} onValueChange={setGroupId} disabled={!groups.length}>
                                <SelectTrigger aria-label="Group">
                                    <SelectValue placeholder={trip.isPending ? "Loading…" : groups.length ? "Pick a group" : "This trip has no groups yet"} />
                                </SelectTrigger>
                                <SelectContent>
                                    {groups.map((g) => (
                                        <SelectItem key={g.id} value={g.id}>
                                            {g.name} · {g.traveller_count} traveller{g.traveller_count === 1 ? "" : "s"}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    )}
                    {error && <p className="text-[13px] text-error">{error}</p>}
                </div>
                <DialogFooter className="gap-2">
                    <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={add.isPending}>
                        Cancel
                    </Button>
                    <Button
                        disabled={!groupId}
                        loading={add.isPending}
                        onClick={() => add.mutate({ id: customer.id, groupId, tripId }, { onSuccess: () => onOpenChange(false), onError: (e) => setError(e.message) })}
                    >
                        Send invite
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
