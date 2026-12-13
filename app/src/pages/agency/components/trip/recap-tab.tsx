import { useEffect, type FC } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useUpdateTripSettings } from "@/features/agency-workspace/hooks/use-workspace";
import { OrgRoles, type TripDetail } from "@/features/agencies/interfaces/agencies.interfaces";
import { tripSettingsSchema, type TripSettingsFormValues } from "@/features/agency-workspace/validation-schemas/workspace.schema";

const defaults = (t: TripDetail): TripSettingsFormValues => ({
    drift_alert_m: t.settings.drift_alert_m ? String(t.settings.drift_alert_m) : "",
    review_url: t.settings.review_url ?? "",
    next_trip_title: t.settings.next_trip_title ?? "",
    next_trip_text: t.settings.next_trip_text ?? "",
    next_trip_url: t.settings.next_trip_url ?? "",
});

/** After the trip (spec §12.11): each traveller gets a branded recap from their journal, a review request and the next-trip offer. */
export const RecapTab: FC<{ trip: TripDetail }> = ({ trip }) => {
    const update = useUpdateTripSettings();
    const isOwner = trip.role === OrgRoles.OWNER;
    const form = useForm<TripSettingsFormValues>({ resolver: zodResolver(tripSettingsSchema), defaultValues: defaults(trip) });
    useEffect(() => {
        form.reset(defaults(trip));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [trip.settings]);

    return (
        <div className="max-w-2xl">
            <p className="mb-4 text-[15px] text-muted-text">
                The day after the trip ends, every traveller gets a notification: “Your {trip.name} recap” — the places they saved and their photos, on a page with your branding, then your review link and the offer
                below.
            </p>
            <Form {...form}>
                <form
                    onSubmit={form.handleSubmit((v) =>
                        update.mutate(
                            { tripId: trip.id, input: { review_url: v.review_url || null, next_trip_title: v.next_trip_title || null, next_trip_text: v.next_trip_text.trim() || null, next_trip_url: v.next_trip_url || null } },
                            { onError: (e) => form.setError("root", { message: e.message }) },
                        ),
                    )}
                    className="flex flex-col gap-4"
                    noValidate
                >
                    <fieldset disabled={!isOwner || update.isPending} className="contents">
                        <FormField
                            control={form.control}
                            name="review_url"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Review link for this trip</FormLabel>
                                    <FormControl>
                                        <Input inputMode="url" placeholder="Empty: the agency's review link (Settings)" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="next_trip_title"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Next trip offer</FormLabel>
                                    <FormControl>
                                        <Input maxLength={120} placeholder="Rhodes in September" {...field} />
                                    </FormControl>
                                    <FormDescription>Empty: no offer on the recap.</FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="next_trip_text"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Offer text</FormLabel>
                                    <FormControl>
                                        <Textarea rows={3} maxLength={500} placeholder="10% off for returning travellers until 31 March." {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="next_trip_url"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Offer link</FormLabel>
                                    <FormControl>
                                        <Input inputMode="url" placeholder="https://youragency.com/rhodes" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        {form.formState.errors.root && <p className="text-[13px] text-error">{form.formState.errors.root.message}</p>}
                        {isOwner ? (
                            <Button type="submit" className="self-end" loading={update.isPending} disabled={!form.formState.isDirty}>
                                Save
                            </Button>
                        ) : (
                            <p className="text-[13px] text-muted-text">Owners change these.</p>
                        )}
                    </fieldset>
                </form>
            </Form>
        </div>
    );
};
