import { useEffect, type FC } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import UnsavedChangesDialog from "@/components/ui/unsaved-changes-dialog";
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard";
import { useSaveItineraryItem } from "@/features/agency-workspace/hooks/use-workspace";
import type { TripDetail } from "@/features/agencies/interfaces/agencies.interfaces";
import type { ItineraryItem } from "@/features/agency-workspace/interfaces/workspace.interfaces";
import { itinerarySchema, parseCoords, type ItineraryFormValues } from "@/features/agency-workspace/validation-schemas/workspace.schema";
import { ITINERARY_KIND_OPTIONS } from "../utils/labels";
import { formatTripDay, tripDays } from "../utils/trip-dates";

const ALL = "__all";

interface Props {
    trip: TripDetail;
    open: boolean;
    item: ItineraryItem | null;
    /** Prefilled day for a new entry. */
    day?: string;
    onOpenChange: (o: boolean) => void;
}

const defaults = (trip: TripDetail, item: ItineraryItem | null, day?: string): ItineraryFormValues => ({
    day: item?.day ?? day ?? trip.starts_on,
    start_time: item?.start_time ?? "",
    end_time: item?.end_time ?? "",
    kind: item?.kind ?? "STOP",
    title: item?.title ?? "",
    notes: item?.notes ?? "",
    group_id: item?.group_id ?? ALL,
    place_name: item?.place_name ?? "",
    address: item?.address ?? "",
    local_address: item?.local_address ?? "",
    coords: item?.lat != null && item.lng != null ? `${item.lat}, ${item.lng}` : "",
    outdoor: item?.outdoor ?? false,
    notify: trip.status !== "past",
});

/** Add or change an itinerary entry; travellers get "Lunch moved to 13:30" unless told not to. */
export const ItineraryDialog: FC<Props> = ({ trip, open, item, day, onOpenChange }) => {
    const save = useSaveItineraryItem(trip.id);
    const form = useForm<ItineraryFormValues>({ resolver: zodResolver(itinerarySchema), defaultValues: defaults(trip, item, day) });
    useEffect(() => {
        if (open) form.reset(defaults(trip, item, day));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, item?.id, day]);
    const { requestClose, dialogProps } = useUnsavedChangesGuard({ isDirty: form.formState.isDirty, disabled: save.isPending, onClose: () => onOpenChange(false) });
    const kind = form.watch("kind");

    const onSubmit = (v: ItineraryFormValues) => {
        const c = v.coords ? parseCoords(v.coords) : null;
        save.mutate(
            {
                id: item?.id,
                input: {
                    day: v.day,
                    start_time: v.start_time || null,
                    end_time: v.end_time || null,
                    kind: v.kind,
                    title: v.title,
                    notes: v.notes.trim() || null,
                    group_id: v.group_id === ALL ? null : v.group_id,
                    place_name: v.place_name || null,
                    address: v.address || null,
                    local_address: v.local_address || null,
                    lat: c?.lat ?? null,
                    lng: c?.lng ?? null,
                    outdoor: v.outdoor,
                    notify: v.notify,
                },
            },
            { onSuccess: () => onOpenChange(false), onError: (e) => form.setError("root", { message: e.message }) },
        );
    };

    return (
        <>
            <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : requestClose())}>
                <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>{item ? "Edit entry" : "New itinerary entry"}</DialogTitle>
                        <DialogDescription>Times are local to the trip. Travellers see the itinerary offline too.</DialogDescription>
                    </DialogHeader>
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    control={form.control}
                                    name="day"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Day</FormLabel>
                                            <Select value={field.value} onValueChange={field.onChange}>
                                                <FormControl>
                                                    <SelectTrigger>
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                </FormControl>
                                                <SelectContent>
                                                    {tripDays(trip.starts_on, trip.ends_on).map((d) => (
                                                        <SelectItem key={d} value={d}>
                                                            {formatTripDay(d, trip.starts_on)}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="kind"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Kind</FormLabel>
                                            <Select
                                                value={field.value}
                                                onValueChange={(v) => {
                                                    field.onChange(v);
                                                    if (v === "HOTEL" || v === "MEAL") form.setValue("outdoor", false);
                                                }}
                                            >
                                                <FormControl>
                                                    <SelectTrigger>
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                </FormControl>
                                                <SelectContent>
                                                    {ITINERARY_KIND_OPTIONS.map((o) => (
                                                        <SelectItem key={o.value} value={o.value}>
                                                            {o.label}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </FormItem>
                                    )}
                                />
                            </div>
                            <FormField
                                control={form.control}
                                name="title"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Title</FormLabel>
                                        <FormControl>
                                            <Input autoFocus maxLength={120} placeholder={kind === "HOTEL" ? "Hotel Lato" : kind === "MEAL" ? "Lunch" : "Knossos palace"} {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <div className="grid grid-cols-2 gap-4">
                                <FormField
                                    control={form.control}
                                    name="start_time"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>{kind === "HOTEL" ? "Check-in" : "Starts"}</FormLabel>
                                            <FormControl>
                                                <Input type="time" {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="end_time"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Ends</FormLabel>
                                            <FormControl>
                                                <Input type="time" {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    control={form.control}
                                    name="place_name"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Place</FormLabel>
                                            <FormControl>
                                                <Input maxLength={120} placeholder="Peskesi" {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="coords"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Location</FormLabel>
                                            <FormControl>
                                                <Input placeholder="35.3387, 25.1442" {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </div>
                            <FormField
                                control={form.control}
                                name="address"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Address</FormLabel>
                                        <FormControl>
                                            <Input maxLength={200} {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            {kind === "HOTEL" && (
                                <FormField
                                    control={form.control}
                                    name="local_address"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Address in the local language</FormLabel>
                                            <FormControl>
                                                <Input maxLength={200} placeholder="Επιμενίδου 15, Ηράκλειο" {...field} />
                                            </FormControl>
                                            <FormDescription>Shown big on the traveller's hotel card, to show a taxi driver.</FormDescription>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            )}
                            <FormField
                                control={form.control}
                                name="notes"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Notes for travellers</FormLabel>
                                        <FormControl>
                                            <Textarea rows={3} maxLength={2000} placeholder="Wear good shoes; bring water." {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            {trip.groups.length > 1 && (
                                <FormField
                                    control={form.control}
                                    name="group_id"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>For</FormLabel>
                                            <Select value={field.value} onValueChange={field.onChange}>
                                                <FormControl>
                                                    <SelectTrigger>
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                </FormControl>
                                                <SelectContent>
                                                    <SelectItem value={ALL}>Everyone on the trip</SelectItem>
                                                    {trip.groups.map((g) => (
                                                        <SelectItem key={g.id} value={g.id}>
                                                            {g.name} only
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </FormItem>
                                    )}
                                />
                            )}
                            <FormField
                                control={form.control}
                                name="outdoor"
                                render={({ field }) => (
                                    <FormItem className="flex items-center justify-between gap-3 rounded-lg border border-hairline p-3">
                                        <div>
                                            <FormLabel>Outdoors</FormLabel>
                                            <FormDescription>If rain is likely, we suggest swapping it with an indoor visit. Needs a location and a start time.</FormDescription>
                                        </div>
                                        <FormControl>
                                            <Switch checked={field.value} onCheckedChange={field.onChange} />
                                        </FormControl>
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="notify"
                                render={({ field }) => (
                                    <FormItem className="flex items-center justify-between gap-3 rounded-lg border border-hairline p-3">
                                        <div>
                                            <FormLabel>Notify travellers</FormLabel>
                                            <FormDescription>{item ? "e.g. “Lunch moved to 13:30”." : "e.g. “New on Wednesday: Boat trip at 10:00”."} Turn off while you're still drafting.</FormDescription>
                                        </div>
                                        <FormControl>
                                            <Switch checked={field.value} onCheckedChange={field.onChange} />
                                        </FormControl>
                                    </FormItem>
                                )}
                            />
                            {form.formState.errors.root && <p className="text-[13px] text-error">{form.formState.errors.root.message}</p>}
                            <DialogFooter className="gap-2">
                                <Button type="button" variant="secondary" onClick={requestClose} disabled={save.isPending}>
                                    Cancel
                                </Button>
                                <Button type="submit" loading={save.isPending}>
                                    {item ? "Save" : "Add entry"}
                                </Button>
                            </DialogFooter>
                        </form>
                    </Form>
                </DialogContent>
            </Dialog>
            <UnsavedChangesDialog {...dialogProps} />
        </>
    );
};
