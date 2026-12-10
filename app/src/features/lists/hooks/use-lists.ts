import { useMutation, useQuery, useQueryClient, type QueryClient, type QueryKey } from "@tanstack/react-query";
import {
    addListItem,
    createList,
    deleteList,
    getListItems,
    getLists,
    getPlaceLists,
    getSavedPlaces,
    removeListItem,
    reorderListItems,
    reorderLists,
    updateList,
} from "../services/lists.services";
import {
    DEFAULT_LIST_ALIAS,
    ListItemSorts,
    type CreateListInput,
    type ListItem,
    type ListItemsPage,
    type ListItemsQuery,
    type PlaceList,
    type PlaceListMembership,
    type PlaceSnapshot,
    type SavedPlace,
} from "../interfaces/lists.interfaces";
import type { PlaceDetails } from "@/features/places/interfaces/places.interfaces";
import { placeKey } from "@/features/places/hooks/use-places";
import { toast } from "@/hooks/use-toast";
import { vibrate } from "@/lib/haptics";

export const LISTS_KEY = ["lists"] as const;
export const SAVED_PLACES_KEY = ["saved-places"] as const;
export const listItemsKey = (id: string, query?: ListItemsQuery) => ["lists", id, "items", query ?? {}] as const;
export const placeListsKey = (placeId: string) => ["lists", "for-place", placeId] as const;
/** Every item of a list in one cache entry (lists hold ≤ 1,000 places), filtered and sorted on the device. */
export const listAllItemsKey = (id: string) => ["lists", id, "items", "all"] as const;

const ALL_ITEMS_PAGE_SIZE = 200;

const isListItemsKey = (key: QueryKey) => key[0] === "lists" && key[2] === "items";

/**
 * Applies `fn` to every cached page of list items (optionally only for some list ids).
 * Returns a rollback that restores the previous data.
 */
export const patchListItems = (qc: QueryClient, fn: (page: ListItemsPage, listId: string) => ListItemsPage, listIds?: (string | null)[]) => {
    const snapshots: [QueryKey, unknown][] = [];
    for (const [key, data] of qc.getQueriesData<ListItemsPage>({ predicate: (q) => isListItemsKey(q.queryKey) })) {
        const listId = String(key[1]);
        if (!data?.data || (listIds && !listIds.includes(listId))) continue;
        snapshots.push([key, data]);
        qc.setQueryData<ListItemsPage>(key, fn(data, listId));
    }
    return () => snapshots.forEach(([key, old]) => qc.setQueryData(key, old));
};

/** Mutation keys used to rehydrate and replay paused offline mutations (see lib/mutation-defaults). */
export const ListMutationKeys = { ADD_ITEM: ["lists", "add-item"], REMOVE_ITEM: ["lists", "remove-item"] } as const;

export interface ListItemVars {
    listId: string;
    place: PlaceSnapshot;
    /** True when the target list is Favorites ("default" alias or the default list id). */
    isFavorite?: boolean;
}

export const useLists = () => useQuery({ queryKey: LISTS_KEY, queryFn: getLists, staleTime: 60_000 });

export const useListItems = (id: string | null, query: ListItemsQuery) =>
    useQuery({ queryKey: listItemsKey(id ?? "", query), queryFn: () => getListItems(id!, query), enabled: !!id });

/** All items of a list (pages fetched in custom order until the end). Works offline once loaded. */
export const useAllListItems = (id: string | null) =>
    useQuery({
        queryKey: listAllItemsKey(id ?? ""),
        queryFn: async (): Promise<ListItemsPage> => {
            const first = await getListItems(id!, { sort: ListItemSorts.CUSTOM, limit: ALL_ITEMS_PAGE_SIZE });
            const data = [...first.data];
            let cursor = first.meta.next_cursor;
            while (cursor) {
                const page = await getListItems(id!, { sort: ListItemSorts.CUSTOM, limit: ALL_ITEMS_PAGE_SIZE, cursor: Number(cursor) });
                data.push(...page.data);
                cursor = page.meta.next_cursor;
            }
            return { list: first.list, data, meta: { total: first.meta.total, next_cursor: null } };
        },
        enabled: !!id,
    });

export const usePlaceLists = (placeId: string | null, enabled = true) =>
    useQuery({ queryKey: placeListsKey(placeId ?? ""), queryFn: () => getPlaceLists(placeId!), enabled: !!placeId && enabled });

/** Every saved place, for heart / bookmark marker badges. */
export const useSavedPlaces = () => useQuery({ queryKey: SAVED_PLACES_KEY, queryFn: getSavedPlaces, staleTime: 60_000 });

const defaultListId = (qc: QueryClient) => qc.getQueryData<PlaceList[]>(LISTS_KEY)?.find((l) => l.is_default)?.id ?? null;

/** Optimistically reflects membership in every cache that shows it. Returns a rollback. */
export const applyMembership = (qc: QueryClient, { listId, place, isFavorite }: ListItemVars, member: boolean) => {
    const favId = defaultListId(qc);
    const realId = listId === DEFAULT_LIST_ALIAS ? favId : listId;
    const fav = isFavorite || listId === DEFAULT_LIST_ALIAS || (!!favId && listId === favId);
    const snapshots: [readonly unknown[], unknown][] = [];
    const update = <T,>(key: readonly unknown[], fn: (old: T) => T) => {
        const old = qc.getQueryData<T>(key);
        if (old === undefined) return;
        snapshots.push([key, old]);
        qc.setQueryData<T>(key, fn(old));
    };

    update<PlaceDetails>(placeKey(place.place_id), (d) => {
        const ids = new Set(d.user_state.list_ids);
        if (realId) {
            if (member) ids.add(realId);
            else ids.delete(realId);
        }
        return { ...d, user_state: { ...d.user_state, list_ids: [...ids], is_favorite: fav ? member : d.user_state.is_favorite } };
    });
    update<SavedPlace[]>(SAVED_PLACES_KEY, (list) => {
        const existing = list.find((s) => s.place_id === place.place_id);
        const ids = new Set(existing?.list_ids ?? []);
        if (realId) {
            if (member) ids.add(realId);
            else ids.delete(realId);
        }
        const next: SavedPlace = {
            place_id: place.place_id,
            name: place.name,
            category: place.category,
            lat: place.lat,
            lng: place.lng,
            list_ids: [...ids],
            is_favorite: fav ? member : (existing?.is_favorite ?? false),
        };
        const rest = list.filter((s) => s.place_id !== place.place_id);
        return next.list_ids.length || next.is_favorite ? [next, ...rest] : rest;
    });
    update<PlaceListMembership[]>(placeListsKey(place.place_id), (ls) => ls.map((l) => (l.id === realId || (fav && l.is_default) ? { ...l, contains: member } : l)));
    update<PlaceList[]>(LISTS_KEY, (ls) => ls.map((l) => (l.id === realId || (fav && l.is_default) ? { ...l, item_count: Math.max(0, l.item_count + (member ? 1 : -1)) } : l)));
    const rollbackItems = patchListItems(
        qc,
        (page) => {
            const has = page.data.some((i) => i.place_id === place.place_id);
            if (!member) {
                const removed = page.data.find((i) => i.place_id === place.place_id);
                if (removed) recentlyRemoved.set(place.place_id, removed);
            }
            if (!member) return has ? { ...page, data: page.data.filter((i) => i.place_id !== place.place_id), meta: { ...page.meta, total: Math.max(0, page.meta.total - 1) } } : page;
            if (has) return page;
            const item: ListItem = {
                place_id: place.place_id,
                name: place.name,
                category: place.category,
                lat: place.lat,
                lng: place.lng,
                thumbnail_url: place.thumbnail_url ?? null,
                position: page.data.reduce((max, i) => Math.max(max, i.position), -1) + 1,
                added_at: new Date().toISOString(),
                distance_m: null,
                note: null,
                visited: false,
                visited_at: null,
                ...(member ? previousItem(qc, place.place_id) : {}),
            };
            return { ...page, data: [...page.data, item], meta: { ...page.meta, total: page.meta.total + 1 } };
        },
        [realId, fav ? DEFAULT_LIST_ALIAS : null].filter(Boolean),
    );
    return () => {
        snapshots.forEach(([key, old]) => qc.setQueryData(key, old));
        rollbackItems();
    };
};

/** Items removed in this session, so "Undo" restores their thumbnail, note and visited state at once. */
const recentlyRemoved = new Map<string, ListItem>();

/** Note / visited state of a place as last seen in any cached list (they belong to the place, not the list). */
const previousItem = (qc: QueryClient, placeId: string): Partial<ListItem> => {
    for (const [, data] of qc.getQueriesData<ListItemsPage>({ predicate: (q) => isListItemsKey(q.queryKey) })) {
        const item = data?.data?.find((i) => i.place_id === placeId);
        if (item) return { note: item.note, visited: item.visited, visited_at: item.visited_at };
    }
    const removed = recentlyRemoved.get(placeId);
    if (removed) return { note: removed.note, visited: removed.visited, visited_at: removed.visited_at, ...(removed.thumbnail_url ? { thumbnail_url: removed.thumbnail_url } : {}) };
    return {};
};

const invalidateListData = (qc: QueryClient, placeId: string) => {
    qc.invalidateQueries({ queryKey: LISTS_KEY });
    qc.invalidateQueries({ queryKey: SAVED_PLACES_KEY });
    qc.invalidateQueries({ queryKey: placeKey(placeId), exact: true });
};

export const useAddListItem = ({ silent = false }: { silent?: boolean } = {}) => {
    const qc = useQueryClient();
    return useMutation({
        mutationKey: ListMutationKeys.ADD_ITEM,
        mutationFn: (vars: ListItemVars) => addListItem(vars.listId, vars.place.place_id),
        onMutate: (vars) => {
            vibrate();
            return { rollback: applyMembership(qc, vars, true) };
        },
        onSuccess: (_r, vars) => {
            if (!silent) toast({ title: vars.listId === DEFAULT_LIST_ALIAS ? `Saved ${vars.place.name} to Favorites` : `Saved ${vars.place.name}`, duration: 2000 });
        },
        onError: (error: Error, _vars, ctx) => {
            ctx?.rollback();
            toast({ title: "Could not save", description: error.message, variant: "error" });
        },
        onSettled: (_r, _e, vars) => invalidateListData(qc, vars.place.place_id),
    });
};

export const useRemoveListItem = ({ silent = false }: { silent?: boolean } = {}) => {
    const qc = useQueryClient();
    return useMutation({
        mutationKey: ListMutationKeys.REMOVE_ITEM,
        mutationFn: (vars: ListItemVars) => removeListItem(vars.listId, vars.place.place_id),
        onMutate: (vars) => {
            vibrate();
            return { rollback: applyMembership(qc, vars, false) };
        },
        onSuccess: (_r, vars) => {
            if (!silent)
                toast({ title: vars.listId === DEFAULT_LIST_ALIAS ? `Removed ${vars.place.name} from Favorites` : `Removed ${vars.place.name}`, duration: 4000 });
        },
        onError: (error: Error, _vars, ctx) => {
            ctx?.rollback();
            toast({ title: "Could not remove", description: error.message, variant: "error" });
        },
        onSettled: (_r, _e, vars) => invalidateListData(qc, vars.place.place_id),
    });
};

export const useCreateList = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (data: CreateListInput) => createList(data),
        onSuccess: (list) => {
            qc.invalidateQueries({ queryKey: LISTS_KEY });
            toast({ title: `Created “${list.name}”`, duration: 2000 });
        },
        onError: (error: Error) => {
            toast({ title: "Could not create list", description: error.message, variant: "error" });
        },
    });
};

export const useUpdateList = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, data }: { id: string; data: Partial<CreateListInput> }) => updateList(id, data),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: LISTS_KEY });
            toast({ title: "List updated", duration: 2000 });
        },
        onError: (error: Error) => {
            toast({ title: "Could not update list", description: error.message, variant: "error" });
        },
    });
};

export const useDeleteList = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => deleteList(id),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: LISTS_KEY });
            qc.invalidateQueries({ queryKey: SAVED_PLACES_KEY });
            toast({ title: "List deleted", description: "Places stay in your other lists.", duration: 2500 });
        },
        onError: (error: Error) => {
            toast({ title: "Could not delete list", description: error.message, variant: "error" });
        },
    });
};

export const useReorderLists = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (ids: string[]) => reorderLists(ids),
        onMutate: async (ids) => {
            const previous = qc.getQueryData<PlaceList[]>(LISTS_KEY);
            if (previous) qc.setQueryData<PlaceList[]>(LISTS_KEY, [...previous].sort((a, b) => (a.is_default ? -1 : b.is_default ? 1 : ids.indexOf(a.id) - ids.indexOf(b.id))));
            return { previous };
        },
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: LISTS_KEY });
            toast({ title: "Lists reordered", duration: 1500 });
        },
        onError: (error: Error, _ids, ctx) => {
            if (ctx?.previous) qc.setQueryData(LISTS_KEY, ctx.previous);
            toast({ title: "Could not reorder lists", description: error.message, variant: "error" });
        },
    });
};

export const useReorderListItems = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ listId, placeIds }: { listId: string; placeIds: string[] }) => reorderListItems(listId, placeIds),
        onMutate: ({ listId, placeIds }) => {
            const rank = new Map(placeIds.map((id, i) => [id, i]));
            const rollback = patchListItems(
                qc,
                (page) => ({ ...page, data: page.data.map((i) => (rank.has(i.place_id) ? { ...i, position: rank.get(i.place_id)! } : i)) }),
                [listId],
            );
            return { rollback };
        },
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: LISTS_KEY });
            toast({ title: "Order saved", duration: 1500 });
        },
        onError: (error: Error, _vars, ctx) => {
            ctx?.rollback();
            qc.invalidateQueries({ queryKey: LISTS_KEY });
            toast({ title: "Could not save the order", description: error.message, variant: "error" });
        },
    });
};
