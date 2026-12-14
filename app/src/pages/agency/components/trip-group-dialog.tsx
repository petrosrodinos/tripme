import { useEffect, type FC } from "react";
import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import UnsavedChangesDialog from "@/components/ui/unsaved-changes-dialog";
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard";
import { useSaveTripGroup } from "@/features/agencies/hooks/use-agencies";
import type { AgencyStaff, TripGroup } from "@/features/agencies/interfaces/agencies.interfaces";
import { tripGroupSchema, type TripGroupFormValues } from "@/features/agencies/validation-schemas/agencies.schema";
import { Routes } from "@/routes/routes";
import { getOrgRoleLabel } from "@/config/constants/dropdowns/agencies/org-role-form.options";

interface TripGroupDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    tripId: string;
    staff: AgencyStaff[];
    /** Edit this group; omitted to add one. */
    group?: TripGroup | null;
}

const defaults = (group?: TripGroup | null): TripGroupFormValues => ({ name: group?.name ?? "", guide_ids: group?.guides.map((g) => g.user_id) ?? [] });

/** A group of the trip (one coach, one guide…): its name and who leads it. */
export const TripGroupDialog: FC<TripGroupDialogProps> = ({ open, onOpenChange, tripId, staff, group }) => {
    const save = useSaveTripGroup();
    const form = useForm<TripGroupFormValues>({ resolver: zodResolver(tripGroupSchema), defaultValues: defaults(group) });

    useEffect(() => {
        if (open) form.reset(defaults(group));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, group?.id]);

    const { requestClose, dialogProps } = useUnsavedChangesGuard({ isDirty: form.formState.isDirty, disabled: save.isPending, onClose: () => onOpenChange(false) });

    const onSubmit = (input: TripGroupFormValues) =>
        save.mutate({ tripId, groupId: group?.id, input }, { onSuccess: () => onOpenChange(false), onError: (error) => form.setError("root", { message: error.message }) });

    return (
        <>
            <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : requestClose())}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>{group ? "Edit group" : "Add a group"}</DialogTitle>
                        <DialogDescription>One group per coach or guide. Travellers in a group see its guides and meeting point; guides see everyone.</DialogDescription>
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
                                            <Input autoFocus maxLength={60} placeholder="e.g. Bus 1" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="guide_ids"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Guides</FormLabel>
                                        <FormDescription>
                                            They join the group as guides and see it in their app; travellers see their name, title, languages and phone.
                                            {staff.length <= 1 && (
                                                <>
                                                    {" "}
                                                    Only you are on the team so far:{" "}
                                                    <Link to={Routes.console.team} className="underline">
                                                        add guides in Team
                                                    </Link>
                                                    .
                                                </>
                                            )}
                                        </FormDescription>
                                        <div className="max-h-56 overflow-y-auto rounded-lg border border-hairline">
                                            {staff.map((s) => {
                                                const checked = field.value.includes(s.user_id);
                                                return (
                                                    <label key={s.user_id} className="flex min-h-12 cursor-pointer items-center gap-3 border-b border-hairline-soft px-3 last:border-b-0">
                                                        <Checkbox
                                                            checked={checked}
                                                            onCheckedChange={(v) => field.onChange(v ? [...field.value, s.user_id] : field.value.filter((id) => id !== s.user_id))}
                                                        />
                                                        <span className="min-w-0 flex-1">
                                                            <span className="block truncate font-medium">{s.name}</span>
                                                            <span className="block truncate text-[13px] text-muted-text">
                                                                {getOrgRoleLabel(s.role)} · {s.email}
                                                            </span>
                                                        </span>
                                                    </label>
                                                );
                                            })}
                                        </div>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            {form.formState.errors.root && <p className="text-[13px] text-error">{form.formState.errors.root.message}</p>}
                            <DialogFooter className="gap-2">
                                <Button type="button" variant="secondary" onClick={requestClose} disabled={save.isPending}>
                                    Cancel
                                </Button>
                                <Button type="submit" loading={save.isPending}>
                                    {group ? "Save" : "Add group"}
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
