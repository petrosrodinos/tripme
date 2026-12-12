import { useEffect, useState, type FC } from "react";
import { CheckCircle2, Copy } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import UnsavedChangesDialog from "@/components/ui/unsaved-changes-dialog";
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard";
import { useAddStaff } from "@/features/agencies/hooks/use-agencies";
import type { AddStaffResult } from "@/features/agencies/interfaces/agencies.interfaces";
import { copyInviteLink } from "@/pages/groups/utils/share";
import { staffSchema, type StaffFormValues } from "@/features/agencies/validation-schemas/agencies.schema";
import { getOrgRoleDescription, OrgRoleFormOptions } from "@/config/constants/dropdowns/agencies/org-role-form.options";

interface StaffDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    agencyId: string;
}

const DEFAULTS: StaffFormValues = { email: "", role: "GUIDE" };

/**
 * Add a guide (or another owner) by email. Someone with a TripMe account joins at once; anyone
 * else gets an invite to create their account, which adds them to the team.
 */
export const StaffDialog: FC<StaffDialogProps> = ({ open, onOpenChange, agencyId }) => {
    const add = useAddStaff();
    const [invited, setInvited] = useState<NonNullable<AddStaffResult["invite"]> | null>(null);
    const form = useForm<StaffFormValues>({ resolver: zodResolver(staffSchema), defaultValues: DEFAULTS });
    const role = form.watch("role");

    useEffect(() => {
        if (open) {
            form.reset(DEFAULTS);
            setInvited(null);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const { requestClose, dialogProps } = useUnsavedChangesGuard({ isDirty: !invited && form.formState.isDirty, disabled: add.isPending, onClose: () => onOpenChange(false) });

    const onSubmit = (values: StaffFormValues) =>
        add.mutate(
            { id: agencyId, ...values },
            {
                onSuccess: ({ invite }) => (invite ? setInvited(invite) : onOpenChange(false)),
                onError: (error) => form.setError("email", { message: error.message }),
            },
        );

    return (
        <>
            <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : requestClose())}>
                <DialogContent className="sm:max-w-md">
                    {invited ? (
                        <>
                            <DialogHeader>
                                <DialogTitle className="flex items-center gap-2">
                                    <CheckCircle2 className="size-5 text-success" /> Invite sent
                                </DialogTitle>
                                <DialogDescription>
                                    {invited.email} doesn't have a TripMe account yet.{" "}
                                    {invited.email_sent ? "We're emailing them an invite link." : "Send them this invite link."} They join the team as soon as they create their account with
                                    this email (or sign in, if they make one first). The link works for 14 days.
                                </DialogDescription>
                            </DialogHeader>
                            <div className="truncate rounded-md bg-surface-soft px-3 py-2.5 font-mono text-[13px] text-muted-text">{invited.invite_url}</div>
                            <DialogFooter className="gap-2">
                                <Button type="button" variant="secondary" onClick={() => void copyInviteLink(invited.invite_url)}>
                                    <Copy /> Copy link
                                </Button>
                                <Button type="button" onClick={() => onOpenChange(false)}>
                                    Done
                                </Button>
                            </DialogFooter>
                        </>
                    ) : (
                    <>
                    <DialogHeader>
                        <DialogTitle>Add to your team</DialogTitle>
                        <DialogDescription>Enter their email. If they don't have a TripMe account yet, we'll invite them to create one.</DialogDescription>
                    </DialogHeader>
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
                            <FormField
                                control={form.control}
                                name="email"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Email</FormLabel>
                                        <FormControl>
                                            <Input autoFocus type="email" autoComplete="off" placeholder="guide@example.com" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="role"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Role</FormLabel>
                                        <Select value={field.value} onValueChange={field.onChange}>
                                            <FormControl>
                                                <SelectTrigger>
                                                    <SelectValue />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                {OrgRoleFormOptions.map((o) => (
                                                    <SelectItem key={o.id} value={o.id}>
                                                        {o.label}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                        <FormDescription>{getOrgRoleDescription(role)}</FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <DialogFooter className="gap-2">
                                <Button type="button" variant="secondary" onClick={requestClose} disabled={add.isPending}>
                                    Cancel
                                </Button>
                                <Button type="submit" loading={add.isPending}>
                                    Add
                                </Button>
                            </DialogFooter>
                        </form>
                    </Form>
                    </>
                    )}
                </DialogContent>
            </Dialog>
            <UnsavedChangesDialog {...dialogProps} />
        </>
    );
};
