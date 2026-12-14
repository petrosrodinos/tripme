import { useEffect, type FC } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import UnsavedChangesDialog from "@/components/ui/unsaved-changes-dialog";
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard";
import { useUpdateStaff } from "@/features/agencies/hooks/use-agencies";
import type { StaffDetail } from "@/features/agencies/interfaces/agencies.interfaces";
import { staffProfileSchema, type StaffProfileFormValues } from "@/features/agencies/validation-schemas/agencies.schema";
import { getOrgRoleDescription, OrgRoleFormOptions } from "@/config/constants/dropdowns/agencies/org-role-form.options";

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    agencyId: string;
    member: StaffDetail;
    /** Owners change roles and write notes; a member editing themselves only changes title and languages. */
    isOwner: boolean;
}

const defaults = (m: StaffDetail): StaffProfileFormValues => ({ role: m.role, job_title: m.job_title ?? "", languages: m.languages ?? "", notes: m.notes ?? "" });

export const StaffEditDialog: FC<Props> = ({ open, onOpenChange, agencyId, member, isOwner }) => {
    const update = useUpdateStaff();
    const form = useForm<StaffProfileFormValues>({ resolver: zodResolver(staffProfileSchema), defaultValues: defaults(member) });
    const role = form.watch("role");
    useEffect(() => {
        if (open) form.reset(defaults(member));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, member.user_id]);
    const { requestClose, dialogProps } = useUnsavedChangesGuard({ isDirty: form.formState.isDirty, disabled: update.isPending, onClose: () => onOpenChange(false) });

    const onSubmit = (v: StaffProfileFormValues) =>
        update.mutate(
            {
                id: agencyId,
                userId: member.user_id,
                job_title: v.job_title || null,
                languages: v.languages || null,
                ...(isOwner ? { notes: v.notes || null, ...(v.role !== member.role ? { role: v.role } : {}) } : {}),
            },
            { onSuccess: () => onOpenChange(false), onError: (e) => form.setError("root", { message: e.message }) }
        );

    return (
        <>
            <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : requestClose())}>
                <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Edit {member.name}</DialogTitle>
                        <DialogDescription>Their name, email and phone come from their TripMe account. This is what your agency keeps about them.</DialogDescription>
                    </DialogHeader>
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
                            <FormField
                                control={form.control}
                                name="job_title"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Job title</FormLabel>
                                        <FormControl>
                                            <Input autoFocus maxLength={80} placeholder="Senior guide" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="languages"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Languages</FormLabel>
                                        <FormControl>
                                            <Input maxLength={120} placeholder="Greek, English, German" {...field} />
                                        </FormControl>
                                        <FormDescription>The languages they guide in.</FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            {isOwner && (
                                <>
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
                                    <FormField
                                        control={form.control}
                                        name="notes"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Private notes</FormLabel>
                                                <FormControl>
                                                    <Textarea rows={4} maxLength={2000} placeholder="Availability, certifications, anything the owners should remember" {...field} />
                                                </FormControl>
                                                <FormDescription>Only owners see these.</FormDescription>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                </>
                            )}
                            {form.formState.errors.root && <p className="text-[13px] text-error">{form.formState.errors.root.message}</p>}
                            <DialogFooter className="gap-2">
                                <Button type="button" variant="secondary" onClick={requestClose} disabled={update.isPending}>
                                    Cancel
                                </Button>
                                <Button type="submit" loading={update.isPending}>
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
