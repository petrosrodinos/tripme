import { useCallback } from "react";
import { useAddListItem, useRemoveListItem } from "./use-lists";
import { DEFAULT_LIST_ALIAS, type PlaceSnapshot } from "../interfaces/lists.interfaces";
import { toast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";

/**
 * One-tap save to Favorites (§3.6). Works offline (queued); removing shows Undo for 4 s.
 */
export const useToggleFavorite = () => {
    const add = useAddListItem({ silent: true });
    const remove = useRemoveListItem({ silent: true });

    return useCallback(
        (place: PlaceSnapshot, isFavorite: boolean) => {
            const vars = { listId: DEFAULT_LIST_ALIAS, place, isFavorite: true };
            if (!isFavorite) {
                add.mutate(vars, { onSuccess: () => toast({ title: `Saved ${place.name} to Favorites`, duration: 2000 }) });
                if (!navigator.onLine) toast({ title: `Saved ${place.name}`, description: "It will sync when you're back online.", duration: 2500 });
                return;
            }
            remove.mutate(vars);
            toast({
                title: `Removed ${place.name} from Favorites`,
                duration: 4000,
                action: (
                    <ToastAction altText="Undo" onClick={() => add.mutate(vars)}>
                        Undo
                    </ToastAction>
                ),
            });
        },
        [add, remove],
    );
};
