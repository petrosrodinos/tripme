import { useState, type FC } from "react";
import { Check, Heart, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useAddListItem, useCreateList, usePlaceLists, useRemoveListItem } from "@/features/lists/hooks/use-lists";
import type { PlaceSnapshot } from "@/features/lists/interfaces/lists.interfaces";
import { cn } from "@/lib/utils";

interface SaveToListDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    place: PlaceSnapshot;
}

/** Add a place to several lists, or create a list inline (§3.6). Each tap saves immediately. */
export const SaveToListDialog: FC<SaveToListDialogProps> = ({ open, onOpenChange, place }) => {
    const { data: lists, isLoading } = usePlaceLists(place.place_id, open);
    const add = useAddListItem();
    const remove = useRemoveListItem();
    const create = useCreateList();
    const [name, setName] = useState("");
    const [creating, setCreating] = useState(false);

    const createAndAdd = () => {
        const trimmed = name.trim();
        if (!trimmed) return;
        create.mutate(
            { name: trimmed },
            {
                onSuccess: (list) => {
                    add.mutate({ listId: list.id, place });
                    setName("");
                    setCreating(false);
                },
            },
        );
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange} closeOnOutsideClick>
            <DialogContent className="sm:max-w-sm">
                <DialogHeader>
                    <DialogTitle>Save to list</DialogTitle>
                    <DialogDescription className="truncate">{place.name}</DialogDescription>
                </DialogHeader>
                <div className="-mx-2 flex max-h-[50dvh] flex-col overflow-y-auto">
                    {isLoading &&
                        Array.from({ length: 3 }, (_, i) => (
                            <div key={i} className="flex items-center gap-3 px-2 py-2.5">
                                <Skeleton className="size-10 rounded-md" />
                                <Skeleton className="h-4 w-1/2" />
                            </div>
                        ))}
                    {lists?.map((l) => (
                        <button
                            key={l.id}
                            type="button"
                            role="checkbox"
                            aria-checked={l.contains}
                            onClick={() => (l.contains ? remove : add).mutate({ listId: l.id, place, isFavorite: l.is_default })}
                            className="flex min-h-14 items-center gap-3 rounded-md px-2 text-left hover:bg-surface-soft"
                        >
                            <span className="grid size-10 flex-none place-items-center rounded-md bg-surface-card text-lg">
                                {l.is_default ? <Heart className="size-5 fill-favorite text-favorite" /> : (l.emoji ?? "📍")}
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="block truncate font-medium text-ink">{l.name}</span>
                                <span className="caption text-muted-text tabular-nums">
                                    {l.item_count} place{l.item_count === 1 ? "" : "s"}
                                </span>
                            </span>
                            <span className={cn("grid size-6 place-items-center rounded-md border-2", l.contains ? "border-primary bg-primary text-white" : "border-hairline")}>
                                {l.contains && <Check className="size-4" strokeWidth={3} />}
                            </span>
                        </button>
                    ))}
                </div>
                {creating ? (
                    <form
                        className="flex gap-2"
                        onSubmit={(e) => {
                            e.preventDefault();
                            createAndAdd();
                        }}
                    >
                        <Input autoFocus value={name} onChange={(e) => setName(e.target.value.slice(0, 60))} placeholder="List name, e.g. Rome 2026" aria-label="New list name" />
                        <Button type="submit" loading={create.isPending} disabled={!name.trim()}>
                            Create
                        </Button>
                    </form>
                ) : (
                    <Button variant="secondary" onClick={() => setCreating(true)} className="w-full">
                        <Plus /> New list
                    </Button>
                )}
            </DialogContent>
        </Dialog>
    );
};
