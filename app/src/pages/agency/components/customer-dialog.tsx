import { useEffect, type FC } from "react";
import { useForm, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { DEFAULT_PHONE_COUNTRY, toE164 } from "@/lib/phone";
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
    date_of_birth: c?.date_of_birth ?? "",
    nationality: c?.nationality ?? "",
    preferred_language: c?.preferred_language ?? "",
    emergency_contact_name: c?.emergency_contact_name ?? "",
    emergency_contact_relation: c?.emergency_contact_relation ?? "",
    emergency_contact_phone: toE164(c?.emergency_contact_phone),
    allergies: c?.allergies ?? "",
    dietary: c?.dietary ?? "",
    medical_notes: c?.medical_notes ?? "",
});

/** Plain text field bound to the form. */
const TextField: FC<{
    form: UseFormReturn<CustomerFormValues>;
    name: Exclude<keyof CustomerFormValues, "phone" | "emergency_contact_phone">;
    label: string;
    placeholder?: string;
    type?: string;
    maxLength?: number;
    multiline?: boolean;
    hint?: string;
}> = ({ form, name, label, placeholder, type, maxLength, multiline, hint }) => (
    <FormField
        control={form.control}
        name={name}
        render={({ field }) => (
            <FormItem>
                <FormLabel>{label}</FormLabel>
                <FormControl>
                    {multiline ? <Textarea rows={3} maxLength={maxLength} placeholder={placeholder} {...field} /> : <Input type={type} maxLength={maxLength} placeholder={placeholder} {...field} />}
                </FormControl>
                {hint && <FormDescription>{hint}</FormDescription>}
                <FormMessage />
            </FormItem>
        )}
    />
);

export const CustomerDialog: FC<Props> = ({ open, onOpenChange, agencyId, customer, onSaved }) => {
    const save = useSaveCustomer(agencyId);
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
                    date_of_birth: v.date_of_birth || null,
                    nationality: v.nationality || null,
                    preferred_language: v.preferred_language || null,
                    emergency_contact_name: v.emergency_contact_name || null,
                    emergency_contact_relation: v.emergency_contact_relation || null,
                    emergency_contact_phone: v.emergency_contact_phone || null,
                    allergies: v.allergies || null,
                    dietary: v.dietary || null,
                    medical_notes: v.medical_notes || null,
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
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <TextField form={form} name="date_of_birth" label="Date of birth" type="date" />
                                        <TextField form={form} name="nationality" label="Nationality" placeholder="Greek" maxLength={80} />
                                    </div>
                                    <TextField form={form} name="preferred_language" label="Preferred language" placeholder="English" maxLength={60} />
                                </TabsContent>
                                <TabsContent value="emergency" className="flex flex-col gap-4">
                                    <p className="text-[13px] text-muted-text">
                                        Kept by you, for you and your guides. Travellers fill in their own emergency card in the app; this is what you know from the booking.
                                    </p>
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <TextField form={form} name="emergency_contact_name" label="Emergency contact" placeholder="Nikos Papadopoulos" maxLength={120} />
                                        <TextField form={form} name="emergency_contact_relation" label="Relationship" placeholder="Husband" maxLength={60} />
                                    </div>
                                    <FormField
                                        control={form.control}
                                        name="emergency_contact_phone"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Emergency contact phone</FormLabel>
                                                <FormControl>
                                                    <PhoneInput defaultCountry={DEFAULT_PHONE_COUNTRY} autoComplete="off" placeholder="Phone number" {...field} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                    <TextField form={form} name="allergies" label="Allergies" multiline maxLength={1000} placeholder="Peanuts, shellfish, bee stings…" />
                                    <TextField form={form} name="dietary" label="Dietary needs" multiline maxLength={1000} placeholder="Vegetarian, halal, gluten-free…" />
                                    <TextField
                                        form={form}
                                        name="medical_notes"
                                        label="Medical and mobility notes"
                                        multiline
                                        maxLength={2000}
                                        placeholder="Medication, conditions, mobility aids, anything a guide should know"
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
