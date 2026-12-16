import { useEffect, type FC } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";
import UnsavedChangesDialog from "@/components/ui/unsaved-changes-dialog";
import { TravellerProfileFields } from "@/components/traveller-profile/profile-fields";
import { profileDefaults, profileInput } from "@/components/traveller-profile/profile-form";
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard";
import { useMyEmergencyCard, useSaveEmergencyCard } from "@/features/my-trips/hooks/use-my-trips";
import { travellerProfileSchema, type TravellerProfileFormValues } from "@/features/agency-workspace/validation-schemas/workspace.schema";

/**
 * The traveller's emergency card (spec §12.10): the same record their agency edits on the customer. Their trip's
 * team can read it only while a trip is running.
 */
export const EmergencyCardDialog: FC<{ open: boolean; onOpenChange: (o: boolean) => void }> = ({ open, onOpenChange }) => {
    const card = useMyEmergencyCard();
    const save = useSaveEmergencyCard();
    const form = useForm<TravellerProfileFormValues>({ resolver: zodResolver(travellerProfileSchema), defaultValues: profileDefaults(card.data) });
    useEffect(() => {
        if (open) form.reset(profileDefaults(card.data));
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
                            onSubmit={form.handleSubmit((v) => save.mutate(profileInput(v), { onSuccess: () => onOpenChange(false), onError: (e) => form.setError("root", { message: e.message }) }))}
                            className="flex flex-col gap-5"
                            noValidate
                        >
                            <TravellerProfileFields control={form.control} />
                            {form.formState.errors.root && <p className="text-[13px] text-error">{form.formState.errors.root.message}</p>}
                            <DialogFooter className="gap-2">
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
