import { useEffect, useState, type FC } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, Heart, ListPlus, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import UnsavedChangesDialog from "@/components/ui/unsaved-changes-dialog";
import { useAddListItem, useCreateList, useLists } from "@/features/lists/hooks/use-lists";
import type { PlaceSnapshot } from "@/features/lists/interfaces/lists.interfaces";
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard";
import { toast } from "@/hooks/use-toast";
import { NewListSchema, type NewListFormValues } from "../validation-schemas/routes.schema";

interface SaveStopsToListDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** The plan's stops (breaks included); duplicates are ignored by the API. */
    places: PlaceSnapshot[];
    defaultListName: string;
}

/** Day plan "Save stops to a list" (§3.9): pick a list or create one inline, then add every stop. */
export const SaveStopsToListDialog: FC<SaveStopsToListDialogProps> = ({ open, onOpenChange, places, defaultListName }) => {
    const lists = useLists();
    const createList = useCreateList();
    const addItem = useAddListItem({ silent: true });
    const [listId, setListId] = useState<string | null>(null);
    const [creating, setCreating] = useState(false);
    const [saving, setSaving] = useState(false);
    const form = useForm<NewListFormValues>({ resolver: zodResolver(NewListSchema), defaultValues: { name: "" } });
    const unique = places.filter((p, i, a) => a.findIndex((x) => x.place_id === p.place_id) === i);

    useEffect(() => {
        if (!open) return;
        form.reset({ name: defaultListName.slice(0, 60) });
        setCreating(false);
        setListId(null);
    }, [open, defaultListName, form]);

    const busy = saving || createList.isPending;
    const { requestClose, dialogProps } = useUnsavedChangesGuard({
        isDirty: creating && form.formState.isDirty,
        disabled: busy,
        onClose: () => onOpenChange(false),
    });

    const createInline = form.handleSubmit((v) =>
        createList.mutate(
            { name: v.name.trim() },
            {
                onSuccess: (list) => {
                    setListId(list.id);
                    setCreating(false);
                    form.reset({ name: "" });
                },
            },
        ),
    );

    const save = async () => {
        const list = lists.data?.find((l) => l.id === listId);
        if (!list) return;
        setSaving(true);
        let saved = 0;
        for (const place of unique) {
            try {
                await addItem.mutateAsync({ listId: list.id, place, isFavorite: list.is_default });
                saved++;
            } catch {
                /* each failure is toasted by the list hook */
            }
        }
        setSaving(false);
        if (saved === unique.length) {
            toast({ title: `Saved ${saved} stop${saved === 1 ? "" : "s"} to “${list.name}”`, duration: 2500 });
            onOpenChange(false);
        } else if (saved > 0) {
            toast({ title: `Saved ${saved} of ${unique.length} stops to “${list.name}”`, description: "Some places couldn't be added.", variant: "error" });
            onOpenChange(false);
        } else {
            toast({ title: "Couldn't save the stops", description: `Nothing was added to “${list.name}”.`, variant: "error" });
        }
    };

    return (
        <>
            <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : requestClose())}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Save stops to a list</DialogTitle>
                        <DialogDescription>
                            Adds all {unique.length} place{unique.length === 1 ? "" : "s"} of this plan. Places already in the list stay as they are.
                        </DialogDescription>
                    </DialogHeader>

                    {lists.isLoading && (
                        <div className="space-y-2" aria-hidden>
                            {Array.from({ length: 3 }, (_, i) => (
                                <Skeleton key={i} className="h-11 w-full rounded-[10px]" />
                            ))}
                        </div>
                    )}
                    {lists.error && (
                        <div className="flex items-center gap-2 rounded-md bg-error/10 px-3 py-2 text-sm text-ink">
                            <AlertTriangle className="size-4 flex-none text-error" />
                            <span className="flex-1">{lists.error.message}</span>
                            <Button size="sm" variant="ghost" onClick={() => void lists.refetch()}>
                                Retry
                            </Button>
                        </div>
                    )}
                    {lists.data && (
                        <RadioGroup value={listId ?? ""} onValueChange={setListId} aria-label="List" className="max-h-[40dvh] gap-0 overflow-y-auto">
                            {lists.data.map((l) => (
                                <label key={l.id} htmlFor={`stops-list-${l.id}`} className="flex min-h-12 cursor-pointer items-center gap-3 border-b border-hairline-soft px-1 py-2 hover:bg-surface-soft">
                                    <RadioGroupItem id={`stops-list-${l.id}`} value={l.id} />
                                    {l.is_default ? <Heart className="size-4 text-favorite" /> : <span className="w-4 text-center">{l.emoji ?? ""}</span>}
                                    <span className="min-w-0 flex-1 truncate text-base text-ink">{l.name}</span>
                                    <span className="caption text-muted-text tabular-nums">{l.item_count}</span>
                                </label>
                            ))}
                        </RadioGroup>
                    )}

                    {creating ? (
                        <Form {...form}>
                            <form onSubmit={createInline} className="flex items-start gap-2">
                                <FormField
                                    control={form.control}
                                    name="name"
                                    render={({ field }) => (
                                        <FormItem className="flex-1">
                                            <FormLabel className="sr-only">New list name</FormLabel>
                                            <FormControl>
                                                <Input {...field} autoFocus maxLength={60} placeholder="New list name" autoComplete="off" />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <Button type="submit" loading={createList.isPending}>
                                    Create
                                </Button>
                            </form>
                        </Form>
                    ) : (
                        <Button variant="ghost" className="self-start px-2 text-primary hover:text-primary" onClick={() => setCreating(true)} disabled={busy}>
                            <Plus /> New list
                        </Button>
                    )}

                    <DialogFooter>
                        <Button variant="outline" onClick={requestClose} disabled={busy}>
                            Cancel
                        </Button>
                        <Button onClick={() => void save()} disabled={!listId || !unique.length} loading={saving}>
                            <ListPlus /> Save {unique.length} stop{unique.length === 1 ? "" : "s"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            <UnsavedChangesDialog {...dialogProps} />
        </>
    );
};
