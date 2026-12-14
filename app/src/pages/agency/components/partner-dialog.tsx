import { useEffect, type FC } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PlaceAutocomplete } from "@/components/places/place-autocomplete";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import UnsavedChangesDialog from "@/components/ui/unsaved-changes-dialog";
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard";
import { PARTNER_BOOKING_ENABLED } from "@/config/features";
import { useTrips } from "@/features/agencies/hooks/use-agencies";
import { useSavePartner } from "@/features/agency-workspace/hooks/use-workspace";
import { PartnerCategories, type Partner } from "@/features/agency-workspace/interfaces/workspace.interfaces";
import { partnerSchema, type PartnerFormValues } from "@/features/agency-workspace/validation-schemas/workspace.schema";
import { partnerCategoryLabel } from "../utils/labels";

const ALL_TRIPS = "__all";

const defaults = (p?: Partner | null): PartnerFormValues => ({
    name: p?.name ?? "",
    category: p?.category ?? "RESTAURANT",
    description: p?.description ?? "",
    price_text: p?.price_text ?? "",
    booking_url: p?.booking_url ?? "",
    place: p ? { name: p.name, address: p.address, lat: p.lat, lng: p.lng, google_place_id: null } : null,
    trip_id: p?.trip_id ?? ALL_TRIPS,
    active: p?.active ?? true,
});

export const PartnerDialog: FC<{ agencyId: string; open: boolean; partner: Partner | null; onOpenChange: (o: boolean) => void }> = ({ agencyId, open, partner, onOpenChange }) => {
    const save = useSavePartner(agencyId);
    const trips = useTrips(agencyId, "all");
    const form = useForm<PartnerFormValues>({ resolver: zodResolver(partnerSchema), defaultValues: defaults(partner) });
    useEffect(() => {
        if (open) form.reset(defaults(partner));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, partner?.id]);
    const { requestClose, dialogProps } = useUnsavedChangesGuard({ isDirty: form.formState.isDirty, disabled: save.isPending, onClose: () => onOpenChange(false) });

    const onSubmit = (v: PartnerFormValues) => {
        const place = v.place!;
        save.mutate(
            {
                id: partner?.id,
                input: {
                    name: v.name,
                    category: v.category,
                    description: v.description.trim() || null,
                    price_text: v.price_text || null,
                    booking_url: v.booking_url || null,
                    address: place.address?.slice(0, 300) || null,
                    lat: place.lat!,
                    lng: place.lng!,
                    trip_id: v.trip_id === ALL_TRIPS ? null : v.trip_id,
                    active: v.active,
                },
            },
            { onSuccess: () => onOpenChange(false), onError: (e) => form.setError("root", { message: e.message }) }
        );
    };

    return (
        <>
            <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : requestClose())}>
                <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>{partner ? "Edit partner place" : "New partner place"}</DialogTitle>
                        <DialogDescription>
                            {PARTNER_BOOKING_ENABLED ? 'Pinned on your travellers\' map with "Book / Add to my trip". Requests come to you here.' : "Pinned on your travellers' map."}
                        </DialogDescription>
                    </DialogHeader>
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
                            <div className="grid gap-4 sm:grid-cols-[1fr_170px]">
                                <FormField
                                    control={form.control}
                                    name="name"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Name</FormLabel>
                                            <FormControl>
                                                <Input autoFocus maxLength={120} placeholder="Lyrarakis winery tasting" {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="category"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Kind</FormLabel>
                                            <Select value={field.value} onValueChange={field.onChange}>
                                                <FormControl>
                                                    <SelectTrigger>
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                </FormControl>
                                                <SelectContent>
                                                    {PartnerCategories.map((c) => (
                                                        <SelectItem key={c} value={c}>
                                                            {partnerCategoryLabel(c)}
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
                                name="description"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Description</FormLabel>
                                        <FormControl>
                                            <Textarea rows={3} maxLength={500} placeholder="Six wines and a meze plate, 90 minutes. Pick-up from the hotel." {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    control={form.control}
                                    name="price_text"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Price</FormLabel>
                                            <FormControl>
                                                <Input maxLength={60} placeholder="€35 per person" {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="booking_url"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Booking link (optional)</FormLabel>
                                            <FormControl>
                                                <Input inputMode="url" placeholder="https://…" {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </div>
                            <FormField
                                control={form.control}
                                name="place"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Location</FormLabel>
                                        <FormControl>
                                            <PlaceAutocomplete
                                                value={field.value}
                                                onChange={(place) => {
                                                    field.onChange(place);
                                                    // A name to start from when there is none yet.
                                                    if (place && !form.getValues("name").trim()) form.setValue("name", place.name.slice(0, 120), { shouldValidate: true, shouldDirty: true });
                                                }}
                                                placeholder="Search the place or its address"
                                                label="Location"
                                            />
                                        </FormControl>
                                        <FormDescription>Pick it from the list: we keep its address and map pin.</FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="trip_id"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Shown on</FormLabel>
                                        <Select value={field.value} onValueChange={field.onChange}>
                                            <FormControl>
                                                <SelectTrigger>
                                                    <SelectValue />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                <SelectItem value={ALL_TRIPS}>All trips</SelectItem>
                                                {(trips.data?.data ?? []).map((t) => (
                                                    <SelectItem key={t.id} value={t.id}>
                                                        {t.name}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="active"
                                render={({ field }) => (
                                    <FormItem className="flex items-center justify-between gap-3 rounded-lg border border-hairline p-3">
                                        <div>
                                            <FormLabel>Visible to travellers</FormLabel>
                                            <FormDescription>Turn off to hide it without deleting it.</FormDescription>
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
                                    {partner ? "Save" : "Add place"}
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
