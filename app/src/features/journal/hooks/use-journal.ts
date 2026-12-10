import { useMutation, useInfiniteQuery, useQuery, useQueryClient, type InfiniteData, type QueryClient, type QueryKey } from "@tanstack/react-query";
import {
    deletePlacePhoto,
    downloadJournalExport,
    getJournal,
    getJournalRecap,
    getPlacePhotos,
    getVisitedMap,
    updateUserPlace,
    uploadPlacePhoto,
} from "../services/journal.services";
import type { JournalEntry, JournalExportFormat, JournalPage, JournalQuery, RecapQuery, UpdateUserPlaceInput, VisitedMapPlace, VisitedPlaceSnapshot } from "../interfaces/journal.interfaces";
import type { PlaceDetails } from "@/features/places/interfaces/places.interfaces";
import { placeKey } from "@/features/places/hooks/use-places";
import { LISTS_KEY, patchListItems } from "@/features/lists/hooks/use-lists";
import { toast } from "@/hooks/use-toast";

export const JOURNAL_KEY = ["journal"] as const;
export const placePhotosKey = (placeId: string) => ["journal", "photos", placeId] as const;
export const JournalMutationKeys = { UPDATE_PLACE: ["journal", "update-place"] } as const;
export const journalTimelineKey = (query: Omit<JournalQuery, "cursor">) => ["journal", "timeline", query] as const;
export const VISITED_MAP_KEY = ["journal", "map"] as const;
export const journalRecapKey = (query: RecapQuery) => ["journal", "recap", query] as const;

const JOURNAL_PAGE_SIZE = 30;

export interface UpdateUserPlaceVars {
    placeId: string;
    data: UpdateUserPlaceInput;
    /** Toast text; omitted for silent saves (e.g. note autosave). */
    message?: string;
    /** Place facts, so a newly visited place shows in the journal at once (also offline). */
    snapshot?: VisitedPlaceSnapshot;
}

const sortByVisitedDesc = (a: { visited_at: string | null }, b: { visited_at: string | null }) => (b.visited_at ?? "").localeCompare(a.visited_at ?? "");

const inRange = (iso: string, query: Omit<JournalQuery, "cursor">) => {
    const day = iso.slice(0, 10);
    return (!query.from || day >= query.from) && (!query.to || day <= query.to);
};

/**
 * Reflects a note / visited change in the journal timeline, visited map and every cached list
 * (notes and visited state belong to the place, §3.6). Returns a rollback.
 */
const applyUserPlaceChange = (qc: QueryClient, { placeId, data, snapshot }: UpdateUserPlaceVars, previousVisitedAt: string | null) => {
    const rollbacks: (() => void)[] = [];
    const visitedAt = (old: string | null) => (data.visited === false ? null : (data.visited_at ?? (data.visited ? (old ?? previousVisitedAt ?? new Date().toISOString()) : old)));

    rollbacks.push(
        patchListItems(qc, (page) =>
            page.data.some((i) => i.place_id === placeId)
                ? {
                      ...page,
                      data: page.data.map((i) =>
                          i.place_id === placeId
                              ? { ...i, ...(data.note !== undefined ? { note: data.note } : {}), ...(data.visited !== undefined ? { visited: data.visited } : {}), visited_at: visitedAt(i.visited_at) }
                              : i,
                      ),
                  }
                : page,
        ),
    );

    const timelines = qc.getQueriesData<InfiniteData<JournalPage>>({ predicate: (q) => q.queryKey[0] === "journal" && q.queryKey[1] === "timeline" });
    for (const [key, old] of timelines) {
        if (!old?.pages?.length) continue;
        const query = ((key as QueryKey)[2] ?? {}) as Omit<JournalQuery, "cursor">;
        const existing = old.pages.flatMap((p) => p.data).find((e) => e.place_id === placeId);
        let pages = old.pages;
        let delta = 0;
        if (data.visited === false) {
            if (existing) {
                pages = pages.map((p) => ({ ...p, data: p.data.filter((e) => e.place_id !== placeId) }));
                delta = -1;
            }
        } else if (existing) {
            const next: JournalEntry = { ...existing, ...(data.note !== undefined ? { note: data.note } : {}), visited_at: visitedAt(existing.visited_at) };
            pages = pages.map((p) => ({ ...p, data: p.data.map((e) => (e.place_id === placeId ? next : e)).sort(sortByVisitedDesc) }));
        } else if (data.visited && snapshot) {
            const at = visitedAt(null)!;
            if (inRange(at, query)) {
                const entry: JournalEntry = {
                    place_id: placeId,
                    name: snapshot.name,
                    category: snapshot.category,
                    lat: snapshot.lat,
                    lng: snapshot.lng,
                    city: null,
                    country: null,
                    country_code: null,
                    thumbnail_url: snapshot.thumbnail_url ?? null,
                    note: data.note ?? null,
                    visited_at: at,
                    photos: [],
                };
                pages = [{ ...pages[0], data: [entry, ...pages[0].data].sort(sortByVisitedDesc) }, ...pages.slice(1)];
                delta = 1;
            }
        }
        if (pages === old.pages) continue;
        if (delta) pages = pages.map((p) => ({ ...p, meta: { ...p.meta, total: Math.max(0, p.meta.total + delta), stats: { ...p.meta.stats, places: Math.max(0, p.meta.stats.places + delta) } } }));
        qc.setQueryData<InfiniteData<JournalPage>>(key, { ...old, pages });
        rollbacks.push(() => qc.setQueryData(key, old));
    }

    const map = qc.getQueryData<VisitedMapPlace[]>(VISITED_MAP_KEY);
    if (map) {
        const current = map.find((m) => m.place_id === placeId);
        let next = map;
        if (data.visited === false) next = map.filter((m) => m.place_id !== placeId);
        else if (current && (data.visited || data.visited_at)) next = map.map((m) => (m.place_id === placeId ? { ...m, visited_at: visitedAt(m.visited_at) } : m));
        else if (!current && data.visited && snapshot) next = [{ place_id: placeId, name: snapshot.name, category: snapshot.category, lat: snapshot.lat, lng: snapshot.lng, visited_at: visitedAt(null) }, ...map];
        if (next !== map) {
            qc.setQueryData(VISITED_MAP_KEY, next);
            rollbacks.push(() => qc.setQueryData(VISITED_MAP_KEY, map));
        }
    }
    return () => rollbacks.forEach((r) => r());
};

/** Note / visited / visited date. Works offline: applied optimistically and replayed on reconnect. */
export const useUpdateUserPlace = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationKey: JournalMutationKeys.UPDATE_PLACE,
        mutationFn: ({ placeId, data }: UpdateUserPlaceVars) => updateUserPlace(placeId, data),
        onMutate: async (vars) => {
            const { placeId, data } = vars;
            const key = placeKey(placeId);
            const previous = qc.getQueryData<PlaceDetails>(key);
            const rollbackJournal = applyUserPlaceChange(qc, vars, previous?.user_state.visited_at ?? null);
            if (previous) {
                const visited_at = data.visited === false ? null : (data.visited_at ?? (data.visited ? (previous.user_state.visited_at ?? new Date().toISOString()) : previous.user_state.visited_at));
                qc.setQueryData<PlaceDetails>(key, {
                    ...previous,
                    user_state: {
                        ...previous.user_state,
                        ...(data.note !== undefined ? { note: data.note } : {}),
                        ...(data.visited !== undefined ? { visited: data.visited } : {}),
                        visited_at,
                    },
                });
            }
            return { previous, rollbackJournal };
        },
        onSuccess: (_r, { message }) => {
            if (message) toast({ title: message, duration: 2000 });
        },
        onError: (error: Error, { placeId }, ctx) => {
            if (ctx?.previous) qc.setQueryData(placeKey(placeId), ctx.previous);
            ctx?.rollbackJournal?.();
            toast({ title: "Could not save", description: error.message, variant: "error" });
        },
        onSettled: (_r, _e, { placeId }) => {
            qc.invalidateQueries({ queryKey: JOURNAL_KEY });
            qc.invalidateQueries({ queryKey: LISTS_KEY });
            qc.invalidateQueries({ queryKey: placeKey(placeId), exact: true });
        },
    });
};

export const usePlacePhotos = (placeId: string | null, enabled = true) =>
    useQuery({ queryKey: placePhotosKey(placeId ?? ""), queryFn: () => getPlacePhotos(placeId!), enabled: !!placeId && enabled, staleTime: 40 * 60_000 });

export const useUploadPlacePhoto = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ placeId, photo, caption }: { placeId: string; photo: Blob; caption?: string }) => uploadPlacePhoto(placeId, photo, caption),
        onSuccess: (_r, { placeId }) => {
            qc.invalidateQueries({ queryKey: JOURNAL_KEY });
            qc.invalidateQueries({ queryKey: placeKey(placeId), exact: true });
            toast({ title: "Photo added to your journal", duration: 2000 });
        },
        onError: (error: Error) => {
            toast({ title: "Could not upload photo", description: error.message, variant: "error" });
        },
    });
};

export const useDeletePlacePhoto = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ placeId, photoId }: { placeId: string; photoId: string }) => deletePlacePhoto(placeId, photoId),
        onSuccess: (_r, { placeId }) => {
            qc.invalidateQueries({ queryKey: JOURNAL_KEY });
            qc.invalidateQueries({ queryKey: placeKey(placeId), exact: true });
            toast({ title: "Photo deleted", duration: 2000 });
        },
        onError: (error: Error) => {
            toast({ title: "Could not delete photo", description: error.message, variant: "error" });
        },
    });
};

/** Visited places timeline, newest first, with notes, photos and stats (§3.12). */
export const useJournal = (query: Omit<JournalQuery, "cursor">) =>
    useInfiniteQuery({
        queryKey: journalTimelineKey(query),
        queryFn: ({ pageParam }) => getJournal({ ...query, limit: query.limit ?? JOURNAL_PAGE_SIZE, cursor: pageParam }),
        initialPageParam: undefined as number | undefined,
        getNextPageParam: (last) => (last.meta.next_cursor ? Number(last.meta.next_cursor) : undefined),
    });

/** Every visited place for the visited map. */
export const useVisitedMap = () => useQuery({ queryKey: VISITED_MAP_KEY, queryFn: getVisitedMap });

/** Trip recap for a date range or a list, with the static map (§3.12). */
export const useJournalRecap = (query: RecapQuery, enabled = true) =>
    useQuery({ queryKey: journalRecapKey(query), queryFn: () => getJournalRecap(query), enabled, staleTime: 5 * 60_000 });

const saveBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
};

/** Downloads visited places as CSV or GPX (authenticated request, saved through an object URL). */
export const useExportJournal = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (format: JournalExportFormat) => downloadJournalExport(format),
        onSuccess: ({ blob, filename }) => {
            saveBlob(blob, filename);
            qc.invalidateQueries({ queryKey: VISITED_MAP_KEY });
            toast({ title: "Export downloaded", description: filename, duration: 2500 });
        },
        onError: (error: Error) => {
            toast({ title: "Could not export", description: error.message, variant: "error" });
        },
    });
};
