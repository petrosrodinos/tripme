import { useEffect, type FC } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import UnsavedChangesDialog from "@/components/ui/unsaved-changes-dialog";
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard";
import { useCreateAgency, useRenameAgency } from "@/features/agencies/hooks/use-agencies";
import type { AgencyDetail } from "@/features/agencies/interfaces/agencies.interfaces";
import { agencySchema, type AgencyFormValues } from "@/features/agencies/validation-schemas/agencies.schema";

interface AgencyFormDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** Rename this agency; omitted to create one. */
    agency?: { id: string; name: string } | null;
    onCreated?: (agency: AgencyDetail) => void;
}

export const AgencyFormDialog: FC<AgencyFormDialogProps> = ({ open, onOpenChange, agency, onCreated }) => {
    const create = useCreateAgency();
    const rename = useRenameAgency();
    const pending = create.isPending || rename.isPending;
    const form = useForm<AgencyFormValues>({ resolver: zodResolver(agencySchema), defaultValues: { name: agency?.name ?? "" } });

    useEffect(() => {
        if (open) form.reset({ name: agency?.name ?? "" });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, agency?.id]);

    const { requestClose, dialogProps } = useUnsavedChangesGuard({ isDirty: form.formState.isDirty, disabled: pending, onClose: () => onOpenChange(false) });

    const onSubmit = ({ name }: AgencyFormValues) => {
        if (agency) rename.mutate({ id: agency.id, name }, { onSuccess: () => onOpenChange(false) });
        else
            create.mutate(name, {
                onSuccess: (created) => {
                    onOpenChange(false);
                    onCreated?.(created);
                },
            });
    };

    return (
        <>
            <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : requestClose())}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>{agency ? "Rename agency" : "Create your agency"}</DialogTitle>
                        {!agency && <DialogDescription>You'll be its owner. Next, add your guides and create your first trip.</DialogDescription>}
                    </DialogHeader>
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
                            <FormField
                                control={form.control}
                                name="name"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Agency name</FormLabel>
                                        <FormControl>
                                            <Input autoFocus maxLength={80} placeholder="e.g. Aegean Tours" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <DialogFooter className="gap-2">
                                <Button type="button" variant="secondary" onClick={requestClose} disabled={pending}>
                                    Cancel
                                </Button>
                                <Button type="submit" loading={pending}>
                                    {agency ? "Save" : "Create agency"}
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
