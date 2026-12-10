import type { QueryClient } from "@tanstack/react-query";
import { addListItem, removeListItem } from "@/features/lists/services/lists.services";
import { updateUserPlace } from "@/features/journal/services/journal.services";
import { ListMutationKeys, type ListItemVars } from "@/features/lists/hooks/use-lists";
import { JournalMutationKeys, type UpdateUserPlaceVars } from "@/features/journal/hooks/use-journal";
import { updatePreferences } from "@/features/users/services/users.services";
import { UserMutationKeys } from "@/features/users/hooks/use-users";
import type { UpdatePreferencesInput } from "@/features/users/interfaces/users.interfaces";

/**
 * Mutation functions by key, so mutations paused while offline can be rehydrated from IndexedDB
 * after a restart and replayed with resumePausedMutations() (§3.13).
 */
export const registerMutationDefaults = (qc: QueryClient) => {
    qc.setMutationDefaults(ListMutationKeys.ADD_ITEM, { mutationFn: (v: ListItemVars) => addListItem(v.listId, v.place.place_id) });
    qc.setMutationDefaults(ListMutationKeys.REMOVE_ITEM, { mutationFn: (v: ListItemVars) => removeListItem(v.listId, v.place.place_id) });
    qc.setMutationDefaults(JournalMutationKeys.UPDATE_PLACE, { mutationFn: (v: UpdateUserPlaceVars) => updateUserPlace(v.placeId, v.data) });
    qc.setMutationDefaults(UserMutationKeys.UPDATE_PREFERENCES, { mutationFn: (v: UpdatePreferencesInput) => updatePreferences(v) });
};
