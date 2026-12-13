import { useEffect, type FC } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import UnsavedChangesDialog from "@/components/ui/unsaved-changes-dialog";
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard";
import { useMyEmergencyCard, useSaveEmergencyCard } from "@/features/my-trips/hooks/use-my-trips";
import type { EmergencyCard } from "@/features/agency-workspace/interfaces/workspace.interfaces";
import { emergencyCardSchema, nullify, type EmergencyCardFormValues } from "@/features/agency-workspace/validation-schemas/workspace.schema";

const FIELDS: { name: keyof EmergencyCardFormValues; label: string; area?: boolean; placeholder?: string; tel?: boolean }[] = [
    { name: "full_name", label: "Full name (as on your passport)" },
    { name: "blood_type", label: "Blood type", placeholder: "e.g. A+" },
    { name: "allergies", label: "Allergies", area: true, placeholder: "e.g. penicillin, peanuts" },
    { name: "medications", label: "Medication", area: true },
    { name: "medical_notes", label: "Other medical notes", area: true, placeholder: "e.g. asthma, diabetic" },
    { name: "insurance_provider", label: "Travel insurance" },
    { name: "insurance_policy", label: "Policy number" },
    { name: "insurance_phone", label: "Insurance emergency phone", tel: true },
    { name: "emergency_contact_name", label: "Emergency contact" },
    { name: "emergency_contact_phone", label: "Their phone", tel: true },
];

const defaults = (c?: EmergencyCard): EmergencyCardFormValues => Object.fromEntries(FIELDS.map((f) => [f.name, c?.[f.name] ?? ""])) as EmergencyCardFormValues;

/** The traveller's emergency card (spec §12.10): theirs, kept on this phone; their trip's team sees it only while a trip runs. */
export const EmergencyCardDialog: FC<{ open: boolean; onOpenChange: (o: boolean) => void }> = ({ open, onOpenChange }) => {
    const card = useMyEmergencyCard();
    const save = useSaveEmergencyCard();
    const form = useForm<EmergencyCardFormValues>({ resolver: zodResolver(emergencyCardSchema), defaultValues: defaults(card.data) });
    useEffect(() => {
        if (open) form.reset(defaults(card.data));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, card.data?.updated_at]);
    const { requestClose, dialogProps } = useUnsavedChangesGuard({ isDirty: form.formState.isDirty, disabled: save.isPending, onClose: () => onOpenChange(false) });

    return (
        <>
            <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : requestClose())}>
                <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Emergency card</DialogTitle>
                        <DialogDescription>For your guide if something happens. Your trip's team can read it only while a trip is running. Every field is optional.</DialogDescription>
                    </DialogHeader>
                    <Form {...form}>
                        <form
                            onSubmit={form.handleSubmit((v) => save.mutate(nullify(v), { onSuccess: () => onOpenChange(false), onError: (e) => form.setError("root", { message: e.message }) }))}
                            className="grid gap-4 sm:grid-cols-2"
                            noValidate
                        >
                            {FIELDS.map((f) => (
                                <FormField
                                    key={f.name}
                                    control={form.control}
                                    name={f.name}
                                    render={({ field }) => (
                                        <FormItem className={f.area || f.name === "full_name" ? "sm:col-span-2" : undefined}>
                                            <FormLabel>{f.label}</FormLabel>
                                            <FormControl>{f.area ? <Textarea rows={2} placeholder={f.placeholder} {...field} /> : <Input inputMode={f.tel ? "tel" : undefined} placeholder={f.placeholder} {...field} />}</FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            ))}
                            {form.formState.errors.root && <p className="text-[13px] text-error sm:col-span-2">{form.formState.errors.root.message}</p>}
                            <DialogFooter className="gap-2 sm:col-span-2">
                                <Button type="button" variant="secondary" onClick={requestClose} disabled={save.isPending}>
                                    Cancel
                                </Button>
                                <Button type="submit" loading={save.isPending}>
                                    Save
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
