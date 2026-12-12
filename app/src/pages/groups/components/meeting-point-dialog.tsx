import { useEffect, type FC } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { LocateFixed, MapPin, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useSetMeetingPoint } from "@/features/groups/hooks/use-groups";
import type { MeetingPoint } from "@/features/groups/interfaces/groups.interfaces";
import { usePreferences } from "@/features/users/hooks/use-users";
import { requestLocation } from "@/hooks/use-location-tracking";
import { useOnline } from "@/hooks/use-online";
import { formatDistance } from "@/lib/format";
import { LocationPermissions, useActiveLocation, useLocationStore } from "@/stores/location";
import { PlaceSearchField } from "@/pages/routes/components/place-suggestions";
import type { RouteEndpoint } from "@/stores/active-route";
import { MEETING_NAME_MAX, MeetingSources, meetingPointSchema, type MeetingPointFormValues, type MeetingSource } from "../validation-schemas/meeting-point.schema";

interface MeetingPointDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    groupId: string;
    /** The current one, when changing it. */
    current: MeetingPoint | null;
}

const defaults = (current: MeetingPoint | null): MeetingPointFormValues => ({
    name: current?.name ?? "",
    source: current ? MeetingSources.SEARCH : MeetingSources.CURRENT,
    spot: current ? { lat: current.lat, lng: current.lng, label: current.name, place_id: current.place_id ?? undefined, google_place_id: current.google_place_id ?? undefined } : null,
});

/** Set or move a group's meeting point: where I am now, or a place found by search; plus a name. */
export const MeetingPointDialog: FC<MeetingPointDialogProps> = ({ open, onOpenChange, groupId, current }) => {
    const save = useSetMeetingPoint();
    const online = useOnline();
    const prefs = usePreferences();
    const near = useActiveLocation();
    const permission = useLocationStore((s) => s.permission);
    const position = useLocationStore((s) => s.position);
    const form = useForm<MeetingPointFormValues>({ resolver: zodResolver(meetingPointSchema), defaultValues: defaults(current) });
    const source = useWatch({ control: form.control, name: "source" });
    const spot = useWatch({ control: form.control, name: "spot" });

    useEffect(() => {
        if (open) form.reset(defaults(current));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    // "Where I am": follows the live GPS fix while the dialog is open.
    const gps = permission === LocationPermissions.GRANTED ? position : null;
    useEffect(() => {
        if (!open || source !== MeetingSources.CURRENT) return;
        form.setValue("spot", gps ? { lat: gps.lat, lng: gps.lng, label: "My location" } : null, { shouldValidate: form.formState.isSubmitted });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, source, gps?.lat, gps?.lng]);

    const changeSource = (next: MeetingSource) => {
        form.setValue("source", next);
        if (next === MeetingSources.SEARCH) form.setValue("spot", null);
        form.clearErrors("spot");
    };

    const pickPlace = (endpoint: RouteEndpoint | null) => {
        if (!endpoint || endpoint.type !== "place") return form.setValue("spot", null);
        form.setValue("spot", { lat: endpoint.lat, lng: endpoint.lng, label: endpoint.label, place_id: endpoint.place_id, google_place_id: endpoint.google_place_id }, { shouldValidate: true });
        // A name to start from; people often keep the place's own name.
        if (!form.getValues("name").trim()) form.setValue("name", endpoint.label.slice(0, MEETING_NAME_MAX), { shouldValidate: true });
    };

    const onSubmit = ({ name, spot: where }: MeetingPointFormValues) => {
        if (!where) return;
        save.mutate(
            {
                id: groupId,
                input: {
                    name: name.trim(),
                    lat: where.lat,
                    lng: where.lng,
                    // A searched place keeps its own name under the chosen one.
                    ...(where.place_id && where.label !== name.trim() ? { address: where.label } : {}),
                    ...(where.place_id ? { place_id: where.place_id } : {}),
                    ...(where.google_place_id ? { google_place_id: where.google_place_id } : {}),
                },
            },
            { onSuccess: () => onOpenChange(false) },
        );
    };

    const searchValue: RouteEndpoint | null =
        source === MeetingSources.SEARCH && spot ? { type: "place", label: spot.label, lat: spot.lat, lng: spot.lng, place_id: spot.place_id, google_place_id: spot.google_place_id } : null;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>{current ? "Change meeting point" : "Set a meeting point"}</DialogTitle>
                    <DialogDescription>Everyone in the group sees it on the map and can get directions to it.</DialogDescription>
                </DialogHeader>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
                        <FormField
                            control={form.control}
                            name="spot"
                            render={() => (
                                <FormItem>
                                    <FormLabel>Where</FormLabel>
                                    <Segmented
                                        label="Where to meet"
                                        value={source}
                                        onChange={changeSource}
                                        options={[
                                            { value: MeetingSources.CURRENT, label: "Where I am", icon: <LocateFixed /> },
                                            { value: MeetingSources.SEARCH, label: "Search a place", icon: <Search /> },
                                        ]}
                                    />
                                    {source === MeetingSources.CURRENT ? (
                                        gps ? (
                                            <div className="flex items-center gap-2.5 rounded-[10px] bg-surface-soft px-3 py-2.5 text-[15px]">
                                                <LocateFixed className="size-4 flex-none text-user-location" />
                                                <span className="min-w-0 flex-1">Your current location</span>
                                                <span className="caption flex-none text-muted-text tabular-nums">±{formatDistance(gps.accuracy, prefs.units)}</span>
                                            </div>
                                        ) : (
                                            <div className="flex items-center gap-3 rounded-[10px] bg-surface-soft px-3 py-2.5">
                                                <MapPin className="size-4 flex-none text-muted-text" />
                                                <span className="min-w-0 flex-1 text-[14px] text-muted-text">
                                                    {permission === LocationPermissions.GRANTED ? "Finding your location…" : "TripMe needs your location for this."}
                                                </span>
                                                {permission !== LocationPermissions.GRANTED && (
                                                    <Button type="button" size="sm" variant="secondary" onClick={() => void requestLocation()}>
                                                        Allow
                                                    </Button>
                                                )}
                                            </div>
                                        )
                                    ) : (
                                        <PlaceSearchField value={searchValue} onChange={pickPlace} lang={prefs.language} near={near} placeholder="Search a place or address" label="Meeting place" />
                                    )}
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Name</FormLabel>
                                    <FormControl>
                                        <Input placeholder="e.g. Main entrance, the fountain" maxLength={MEETING_NAME_MAX} autoComplete="off" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <DialogFooter>
                            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                                Cancel
                            </Button>
                            <Button type="submit" loading={save.isPending} disabled={!online}>
                                {current ? "Save" : "Set meeting point"}
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
};
