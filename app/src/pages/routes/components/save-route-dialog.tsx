import { useEffect, type FC } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import UnsavedChangesDialog from "@/components/ui/unsaved-changes-dialog";
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard";
import { SaveRouteSchema, type SaveRouteFormValues } from "../validation-schemas/routes.schema";

interface SaveRouteDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    defaultName: string;
    title: string;
    description: string;
    pending: boolean;
    onSave: (name: string) => Promise<unknown>;
}

/** Name and save a route or day plan (stored per user, available on every device). */
export const SaveRouteDialog: FC<SaveRouteDialogProps> = ({ open, onOpenChange, defaultName, title, description, pending, onSave }) => {
    const form = useForm<SaveRouteFormValues>({ resolver: zodResolver(SaveRouteSchema), defaultValues: { name: defaultName } });

    useEffect(() => {
        if (open) form.reset({ name: defaultName.slice(0, 100) });
    }, [open, defaultName, form]);

    const { requestClose, dialogProps } = useUnsavedChangesGuard({
        isDirty: form.formState.isDirty,
        disabled: pending,
        onClose: () => onOpenChange(false),
    });

    const submit = form.handleSubmit(async (values) => {
        try {
            await onSave(values.name.trim());
            onOpenChange(false);
        } catch {
            /* the mutation toasts the error; keep the dialog open */
        }
    });

    return (
        <>
            <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : requestClose())}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>{title}</DialogTitle>
                        <DialogDescription>{description}</DialogDescription>
                    </DialogHeader>
                    <Form {...form}>
                        <form onSubmit={submit} className="space-y-5">
                            <FormField
                                control={form.control}
                                name="name"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Name</FormLabel>
                                        <FormControl>
                                            <Input {...field} autoComplete="off" maxLength={100} placeholder="e.g. Old town walk" />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <DialogFooter>
                                <Button type="button" variant="outline" onClick={requestClose} disabled={pending}>
                                    Cancel
                                </Button>
                                <Button type="submit" loading={pending}>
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
