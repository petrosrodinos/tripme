import { useEffect, useState, type FC } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { NotebookPen, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import UnsavedChangesDialog from "@/components/ui/unsaved-changes-dialog";
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard";
import { useDeleteKnowledge, useKnowledge, useSaveKnowledge } from "@/features/agency-workspace/hooks/use-workspace";
import type { KnowledgeEntry } from "@/features/agency-workspace/interfaces/workspace.interfaces";
import { knowledgeSchema, type KnowledgeFormValues } from "@/features/agency-workspace/validation-schemas/workspace.schema";
import { formatAgo } from "@/lib/format";

/** Notes the AI guide answers from: agency-wide, or for one trip (they come first for its travellers). */
export const KnowledgeList: FC<{ agencyId: string; tripId?: string }> = ({ agencyId, tripId }) => {
    const notes = useKnowledge(agencyId, tripId);
    const remove = useDeleteKnowledge(agencyId);
    const [editing, setEditing] = useState<{ open: boolean; entry: KnowledgeEntry | null }>({ open: false, entry: null });
    const [confirm, setConfirm] = useState<KnowledgeEntry | null>(null);

    return (
        <>
            <div className="mb-3 flex justify-end">
                <Button onClick={() => setEditing({ open: true, entry: null })}>
                    <Plus /> Add note
                </Button>
            </div>
            {notes.isPending ? (
                <Skeleton className="h-40 rounded-lg" />
            ) : notes.isError ? (
                <p className="text-error">{notes.error.message}</p>
            ) : !notes.data.length ? (
                <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-hairline p-8 text-center">
                    <NotebookPen className="size-8 text-muted-text" />
                    <p className="font-semibold">No notes yet</p>
                    <p className="max-w-md text-[15px] text-muted-text">
                        {tripId
                            ? "Add what this trip's travellers ask about: the hotel's breakfast hours, what to bring on the boat day, the guide's tips."
                            : "Add what every traveller should know: tipping, dress codes, your favourite tavernas, how to reach you."}{" "}
                        The AI guide answers from these, and never invents what isn't here.
                    </p>
                </div>
            ) : (
                <ul className="flex flex-col gap-3">
                    {notes.data.map((n) => (
                        <li key={n.id} className="rounded-lg border border-hairline p-4">
                            <div className="flex items-start gap-2">
                                <div className="min-w-0 flex-1">
                                    <div className="font-semibold">{n.title}</div>
                                    <div className="text-[13px] text-muted-text">Updated {formatAgo(n.updated_at)}</div>
                                </div>
                                <Button variant="ghost" size="icon-sm" aria-label={`Edit ${n.title}`} onClick={() => setEditing({ open: true, entry: n })}>
                                    <Pencil />
                                </Button>
                                <Button variant="ghost" size="icon-sm" aria-label={`Delete ${n.title}`} onClick={() => setConfirm(n)}>
                                    <Trash2 />
                                </Button>
                            </div>
                            <p className="mt-2 line-clamp-4 whitespace-pre-wrap text-[15px]">{n.body}</p>
                        </li>
                    ))}
                </ul>
            )}
            <KnowledgeDialog agencyId={agencyId} tripId={tripId} open={editing.open} entry={editing.entry} onOpenChange={(open) => setEditing((s) => ({ ...s, open }))} />
            <ConfirmationDialog
                isOpen={!!confirm}
                onClose={() => setConfirm(null)}
                title={`Delete "${confirm?.title}"?`}
                description="The AI guide stops using it."
                confirmText="Delete"
                variant="destructive"
                isLoading={remove.isPending}
                onConfirm={() => confirm && remove.mutate(confirm.id, { onSuccess: () => setConfirm(null) })}
            />
        </>
    );
};

const KnowledgeDialog: FC<{ agencyId: string; tripId?: string; open: boolean; entry: KnowledgeEntry | null; onOpenChange: (o: boolean) => void }> = ({ agencyId, tripId, open, entry, onOpenChange }) => {
    const save = useSaveKnowledge(agencyId);
    const form = useForm<KnowledgeFormValues>({ resolver: zodResolver(knowledgeSchema), defaultValues: { title: "", body: "" } });
    useEffect(() => {
        if (open) form.reset({ title: entry?.title ?? "", body: entry?.body ?? "" });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, entry?.id]);
    const { requestClose, dialogProps } = useUnsavedChangesGuard({ isDirty: form.formState.isDirty, disabled: save.isPending, onClose: () => onOpenChange(false) });

    return (
        <>
            <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : requestClose())}>
                <DialogContent className="sm:max-w-xl">
                    <DialogHeader>
                        <DialogTitle>{entry ? "Edit note" : "New note"}</DialogTitle>
                        <DialogDescription>{tripId ? "Only this trip's travellers' guide uses it." : "The guide uses it on all your trips."}</DialogDescription>
                    </DialogHeader>
                    <Form {...form}>
                        <form
                            onSubmit={form.handleSubmit((v) =>
                                save.mutate({ id: entry?.id, input: { ...v, trip_id: entry ? undefined : (tripId ?? null) } }, { onSuccess: () => onOpenChange(false), onError: (e) => form.setError("root", { message: e.message }) }),
                            )}
                            className="flex flex-col gap-4"
                            noValidate
                        >
                            <FormField
                                control={form.control}
                                name="title"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Title</FormLabel>
                                        <FormControl>
                                            <Input autoFocus maxLength={120} placeholder="e.g. Hotel breakfast" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="body"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>What the guide should know</FormLabel>
                                        <FormControl>
                                            <Textarea rows={8} maxLength={20000} placeholder="Breakfast is 7:00–10:00 on the terrace. Ask reception for a packed breakfast on the boat day." {...field} />
                                        </FormControl>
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
                                    Save note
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
