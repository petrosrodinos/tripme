import { useEffect, type FC } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import UnsavedChangesDialog from "@/components/ui/unsaved-changes-dialog";
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard";
import { useCreateTrip, useUpdateTrip } from "@/features/agencies/hooks/use-agencies";
import type { TripDetail, TripSummary } from "@/features/agencies/interfaces/agencies.interfaces";
import { tripSchema, type TripFormValues } from "@/features/agencies/validation-schemas/agencies.schema";

interface TripFormDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    agencyId: string;
    /** Edit this trip; omitted to create one. */
    trip?: TripSummary | null;
    onCreated?: (trip: TripDetail) => void;
}

const defaults = (trip?: TripSummary | null): TripFormValues => ({ name: trip?.name ?? "", description: trip?.description ?? "", starts_on: trip?.starts_on ?? "", ends_on: trip?.ends_on ?? "" });

export const TripFormDialog: FC<TripFormDialogProps> = ({ open, onOpenChange, agencyId, trip, onCreated }) => {
    const create = useCreateTrip();
    const update = useUpdateTrip();
    const pending = create.isPending || update.isPending;
    const form = useForm<TripFormValues>({ resolver: zodResolver(tripSchema), defaultValues: defaults(trip) });
    const startsOn = form.watch("starts_on");

    useEffect(() => {
        if (open) form.reset(defaults(trip));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, trip?.id]);

    const { requestClose, dialogProps } = useUnsavedChangesGuard({ isDirty: form.formState.isDirty, disabled: pending, onClose: () => onOpenChange(false) });
    const onError = (error: Error) => form.setError("root", { message: error.message });

    const onSubmit = (input: TripFormValues) => {
        if (trip) update.mutate({ id: trip.id, input }, { onSuccess: () => onOpenChange(false), onError });
        else
            create.mutate(
                { agencyId, input },
                {
                    onSuccess: (created) => {
                        onOpenChange(false);
                        onCreated?.(created);
                    },
                    onError,
                },
            );
    };

    return (
        <>
            <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : requestClose())}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>{trip ? "Edit trip" : "New trip"}</DialogTitle>
                        <DialogDescription>Travellers' location sharing for this trip turns off on its own a day after the last day.</DialogDescription>
                    </DialogHeader>
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
                            <FormField
                                control={form.control}
                                name="name"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Name</FormLabel>
                                        <FormControl>
                                            <Input autoFocus maxLength={80} placeholder="e.g. Crete, 12–18 May" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="description"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>
                                            Description <span className="font-normal text-muted-text">(optional)</span>
                                        </FormLabel>
                                        <FormControl>
                                            <Textarea rows={4} maxLength={2000} placeholder="What's the trip about? Highlights, what to bring, anything travellers should know." {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <div className="grid grid-cols-2 gap-3">
                                <FormField
                                    control={form.control}
                                    name="starts_on"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>First day</FormLabel>
                                            <FormControl>
                                                <DatePicker value={field.value} onChange={field.onChange} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="ends_on"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Last day</FormLabel>
                                            <FormControl>
                                                <DatePicker value={field.value} onChange={field.onChange} min={startsOn || undefined} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </div>
                            {form.formState.errors.root && <p className="text-[13px] text-error">{form.formState.errors.root.message}</p>}
                            <DialogFooter className="gap-2">
                                <Button type="button" variant="secondary" onClick={requestClose} disabled={pending}>
                                    Cancel
                                </Button>
                                <Button type="submit" loading={pending}>
                                    {trip ? "Save" : "Create trip"}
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
