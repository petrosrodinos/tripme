import { useEffect, type FC } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { DEFAULT_PHONE_COUNTRY, toE164 } from "@/lib/phone";
import { TravellerProfileFields } from "@/components/traveller-profile/profile-fields";
import { profileDefaults, profileInput } from "@/components/traveller-profile/profile-form";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import UnsavedChangesDialog from "@/components/ui/unsaved-changes-dialog";
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard";
import { useSaveCustomer } from "@/features/agency-workspace/hooks/use-workspace";
import type { CustomerDetail } from "@/features/agency-workspace/interfaces/workspace.interfaces";
import { customerSchema, parseTags, type CustomerFormValues } from "@/features/agency-workspace/validation-schemas/workspace.schema";

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    agencyId: string;
    customer?: CustomerDetail | null;
    onSaved?: (c: CustomerDetail) => void;
}

const defaults = (c?: CustomerDetail | null): CustomerFormValues => ({
    name: c?.name ?? "",
    email: c?.email ?? "",
    phone: toE164(c?.phone),
    notes: c?.notes ?? "",
    tags: c?.tags.join(", ") ?? "",
    profile: profileDefaults(c?.profile),
});

export const CustomerDialog: FC<Props> = ({ open, onOpenChange, agencyId, customer, onSaved }) => {
    const save = useSaveCustomer(agencyId);
    const locked = !!customer?.profile_locked;
    const form = useForm<CustomerFormValues>({ resolver: zodResolver(customerSchema), defaultValues: defaults(customer) });
    useEffect(() => {
        if (open) form.reset(defaults(customer));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, customer?.id]);
    const { requestClose, dialogProps } = useUnsavedChangesGuard({ isDirty: form.formState.isDirty, disabled: save.isPending, onClose: () => onOpenChange(false) });

    const onSubmit = (v: CustomerFormValues) =>
        save.mutate(
            {
                id: customer?.id,
                input: {
                    name: v.name || null,
                    email: v.email || null,
                    phone: v.phone || null,
                    notes: v.notes.trim() || null,
                    tags: parseTags(v.tags),
                    // Only what was touched: the details may be the traveller's own, which this form may not even show.
                    profile: profileInput(v.profile, form.formState.dirtyFields.profile),
                },
            },
            {
                onSuccess: (c) => {
                    onOpenChange(false);
                    onSaved?.(c);
                },
                onError: (e) => form.setError("root", { message: e.message }),
            }
        );

    return (
        <>
            <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : requestClose())}>
                <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>{customer ? "Edit customer" : "Add a customer"}</DialogTitle>
                        <DialogDescription>Travellers you invite to a trip are added on their own; add others here (e.g. from a booking).</DialogDescription>
                    </DialogHeader>
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
                            <Tabs defaultValue="details">
                                <TabsList className="mb-4 w-full">
                                    <TabsTrigger value="details" className="flex-1">
                                        Details
                                    </TabsTrigger>
                                    <TabsTrigger value="emergency" className="flex-1">
                                        Emergency &amp; health
                                    </TabsTrigger>
                                </TabsList>
                                <TabsContent value="details" className="flex flex-col gap-4">
                                    <FormField
                                        control={form.control}
                                        name="name"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Name</FormLabel>
                                                <FormControl>
                                                    <Input autoFocus maxLength={80} placeholder="Maria Papadopoulou" {...field} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <FormField
                                            control={form.control}
                                            name="email"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Email</FormLabel>
                                                    <FormControl>
                                                        <Input type="email" inputMode="email" autoComplete="off" placeholder="maria@example.com" {...field} />
                                                    </FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                        <FormField
                                            control={form.control}
                                            name="phone"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Phone</FormLabel>
                                                    <FormControl>
                                                        <PhoneInput defaultCountry={DEFAULT_PHONE_COUNTRY} autoComplete="off" placeholder="Phone number" {...field} />
                                                    </FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                    </div>
                                    <FormField
                                        control={form.control}
                                        name="tags"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Tags</FormLabel>
                                                <FormControl>
                                                    <Input placeholder="vip, wine lovers" {...field} />
                                                </FormControl>
                                                <FormDescription>Separate with commas.</FormDescription>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                    <FormField
                                        control={form.control}
                                        name="notes"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Notes</FormLabel>
                                                <FormControl>
                                                    <Textarea rows={4} maxLength={4000} placeholder="Preferences, past feedback, how they found you…" {...field} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                </TabsContent>
                                <TabsContent value="emergency" className="mt-0">
                                    <TravellerProfileFields
                                        control={form.control}
                                        path="profile"
                                        placeholderOverride={locked ? "Private to them" : undefined}
                                        intro={
                                            <p className="text-[13px] text-muted-text">
                                                {locked
                                                    ? "This customer has a TripMe account, so these details are theirs: they fill them in themselves and you can read them while one of your trips with them is running. Anything you type here is added to their emergency card."
                                                    : "The same details a traveller keeps on their emergency card in the app. If this customer creates an account, they become one record that you and they both edit."}
                                            </p>
                                        }
                                    />
                                </TabsContent>
                            </Tabs>
                            {form.formState.errors.root && <p className="text-[13px] text-error">{form.formState.errors.root.message}</p>}
                            <DialogFooter className="gap-2">
                                <Button type="button" variant="secondary" onClick={requestClose} disabled={save.isPending}>
                                    Cancel
                                </Button>
                                <Button type="submit" loading={save.isPending}>
                                    {customer ? "Save" : "Add customer"}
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
