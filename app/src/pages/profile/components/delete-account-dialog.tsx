import type { FC } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Button } from "@/components/ui/button";
import UnsavedChangesDialog from "@/components/ui/unsaved-changes-dialog";
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard";
import { useDeleteAccount } from "@/features/users/hooks/use-users";
import { DELETE_CONFIRMATION_WORD, deleteAccountSchema, type DeleteAccountFormValues } from "../validation-schemas/profile.schema";

interface DeleteAccountDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

/** Hard-deletes the account: requires the password and typing DELETE (mockup `S.dialog==='delete'`). */
export const DeleteAccountDialog: FC<DeleteAccountDialogProps> = ({ open, onOpenChange }) => {
    const deleteAccount = useDeleteAccount();
    const form = useForm<DeleteAccountFormValues>({ resolver: zodResolver(deleteAccountSchema), defaultValues: { password: "", confirmation: "" } });
    const confirmed = form.watch("confirmation").trim() === DELETE_CONFIRMATION_WORD;
    const hasPassword = form.watch("password").length > 0;

    const { requestClose, dialogProps } = useUnsavedChangesGuard({
        isDirty: form.formState.isDirty,
        disabled: deleteAccount.isPending,
        onClose: () => {
            form.reset();
            onOpenChange(false);
        },
    });

    return (
        <>
            <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : requestClose())}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle className="font-serif text-[22px] font-medium">Delete your account?</DialogTitle>
                        <DialogDescription>
                            This permanently removes your lists and favorites, saved routes and day plans, journal entries and photos, place conversations and preferences. It can't be undone.
                        </DialogDescription>
                    </DialogHeader>
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit((d) => deleteAccount.mutate(d.password))} className="flex flex-col gap-4" noValidate>
                            <FormField
                                control={form.control}
                                name="password"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Your password</FormLabel>
                                        <FormControl>
                                            <PasswordInput autoComplete="current-password" placeholder="Your password" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="confirmation"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>
                                            Type <b>{DELETE_CONFIRMATION_WORD}</b> to confirm
                                        </FormLabel>
                                        <FormControl>
                                            <Input autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder={DELETE_CONFIRMATION_WORD} {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <DialogFooter className="mt-2 flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                                <Button type="button" variant="ghost" onClick={requestClose} disabled={deleteAccount.isPending}>
                                    Cancel
                                </Button>
                                <Button type="submit" variant="destructive" disabled={!confirmed || !hasPassword} loading={deleteAccount.isPending}>
                                    Delete account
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
