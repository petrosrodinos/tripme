import { useEffect, type FC } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import UnsavedChangesDialog from "@/components/ui/unsaved-changes-dialog";
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard";
import { ListEmojiOptions } from "@/config/constants/dropdowns/lists/list-emoji.options";
import { useCreateList, useUpdateList } from "@/features/lists/hooks/use-lists";
import type { PlaceList } from "@/features/lists/interfaces/lists.interfaces";
import { LIST_NAME_MAX_LENGTH, listFormSchema, type ListFormValues } from "@/pages/saved/validation-schemas/list.schema";
import { cn } from "@/lib/utils";

interface ListFormDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** Rename this list; omitted to create a new one. */
    list?: Pick<PlaceList, "id" | "name" | "emoji"> | null;
    onCreated?: (list: PlaceList) => void;
}

/** Create or rename a list: name (max 60, unique per user) and an optional emoji icon (§3.6). */
export const ListFormDialog: FC<ListFormDialogProps> = ({ open, onOpenChange, list, onCreated }) => {
    const create = useCreateList();
    const update = useUpdateList();
    const pending = create.isPending || update.isPending;
    const defaults: ListFormValues = { name: list?.name ?? "", emoji: list?.emoji ?? null };
    const form = useForm<ListFormValues>({ resolver: zodResolver(listFormSchema), defaultValues: defaults });

    useEffect(() => {
        if (open) form.reset({ name: list?.name ?? "", emoji: list?.emoji ?? null });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, list?.id]);

    const close = () => {
        form.reset(defaults);
        onOpenChange(false);
    };
    const { requestClose, dialogProps } = useUnsavedChangesGuard({ isDirty: form.formState.isDirty, disabled: pending, onClose: close });

    const onSubmit = (values: ListFormValues) => {
        const data = { name: values.name.trim(), emoji: values.emoji };
        if (list) {
            update.mutate({ id: list.id, data }, { onSuccess: () => onOpenChange(false) });
        } else {
            create.mutate(data, {
                onSuccess: (created) => {
                    onOpenChange(false);
                    onCreated?.(created);
                },
            });
        }
    };

    return (
        <>
            <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : requestClose())}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>{list ? "Rename list" : "New list"}</DialogTitle>
                        <DialogDescription>{list ? "Change the name or icon." : "Group places for a trip, a city or a theme."}</DialogDescription>
                    </DialogHeader>
                    <Form {...form}>
                        <form id="list-form" onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4">
                            <FormField
                                control={form.control}
                                name="name"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Name</FormLabel>
                                        <FormControl>
                                            <Input {...field} autoFocus maxLength={LIST_NAME_MAX_LENGTH} placeholder="e.g. Rome 2026" />
                                        </FormControl>
                                        <div className="flex justify-between gap-2">
                                            <FormMessage />
                                            <span className="caption ml-auto text-muted-text tabular-nums">
                                                {field.value.length}/{LIST_NAME_MAX_LENGTH}
                                            </span>
                                        </div>
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="emoji"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Icon (optional)</FormLabel>
                                        <div role="radiogroup" aria-label="List icon" className="flex flex-wrap gap-1.5">
                                            <button
                                                type="button"
                                                role="radio"
                                                aria-checked={!field.value}
                                                onClick={() => field.onChange(null)}
                                                className={cn("h-11 rounded-md border px-3 text-sm font-medium", !field.value ? "border-primary bg-primary/10 text-ink" : "border-hairline text-muted-text hover:bg-surface-soft")}
                                            >
                                                None
                                            </button>
                                            {ListEmojiOptions.map((o) => (
                                                <button
                                                    key={o.id}
                                                    type="button"
                                                    role="radio"
                                                    aria-checked={field.value === o.id}
                                                    aria-label={o.label}
                                                    title={o.label}
                                                    onClick={() => field.onChange(o.id)}
                                                    className={cn("grid size-11 place-items-center rounded-md border text-xl", field.value === o.id ? "border-primary bg-primary/10" : "border-hairline hover:bg-surface-soft")}
                                                >
                                                    {o.id}
                                                </button>
                                            ))}
                                        </div>
                                    </FormItem>
                                )}
                            />
                        </form>
                    </Form>
                    <DialogFooter className="gap-2">
                        <Button variant="secondary" onClick={requestClose} disabled={pending}>
                            Cancel
                        </Button>
                        <Button type="submit" form="list-form" loading={pending}>
                            {list ? "Save" : "Create list"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            <UnsavedChangesDialog {...dialogProps} />
        </>
    );
};
