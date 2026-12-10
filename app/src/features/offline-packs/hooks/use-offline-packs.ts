import { useCallback, useSyncExternalStore } from "react";
import { onlineManager, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
    createOfflinePack,
    deleteOfflinePack,
    getOfflinePack,
    getOfflinePackData,
    getOfflinePacks,
    previewOfflinePack,
    refreshOfflinePack,
} from "../services/offline-packs.services";
import {
    OfflinePackStatuses,
    PackDownloadPhases,
    type CreatePackInput,
    type LocalPackSummary,
    type OfflinePackEntry,
    type OfflinePackListResponse,
    type OfflinePacksOverview,
    type PackDownloadProgress,
    type PackSourceInput,
    type OfflinePack,
} from "../interfaces/offline-packs.interfaces";
import { deleteStoredPack, getStoredPacks, requestPersistentStorage, saveStoredPack, type OfflinePackConversation, type OfflinePackPlace, type StoredPack } from "@/lib/offline-store";
import { apiErrorStatus } from "@/config/api/axios";
import { LISTS_KEY } from "@/features/lists/hooks/use-lists";
import { toast } from "@/hooks/use-toast";

export const OFFLINE_PACKS_KEY = ["offline-packs"] as const;
const OVERVIEW_KEY = ["offline-packs", "overview"] as const;

const POLL_MS = 3000;
/** The server waits up to 15 min for missing summaries before finalizing a pack. */
const BUILD_TIMEOUT_MS = 20 * 60_000;

// ───────────── Download progress (in memory, shared by every screen) ─────────────

let progress = new Map<string, PackDownloadProgress>();
const listeners = new Set<() => void>();
const running = new Set<string>();

const setProgress = (id: string, value: PackDownloadProgress | null) => {
    const next = new Map(progress);
    if (value) next.set(id, value);
    else next.delete(id);
    progress = next;
    listeners.forEach((l) => l());
};

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

/** Live build / download progress of every pack being fetched on this device. */
export const usePackDownloads = () => useSyncExternalStore(subscribe, () => progress, () => progress);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Waits for the server to build the pack, downloads it in pages and saves it on this device.
 * Runs outside React so it keeps going when the user leaves the screen.
 */
const runPackDownload = async (qc: QueryClient, id: string) => {
    if (running.has(id)) return;
    running.add(id);
    let name = "Offline pack";
    try {
        setProgress(id, { phase: PackDownloadPhases.BUILDING, done: 0, total: 0 });
        let pack = await getOfflinePack(id);
        name = pack.name;
        const started = Date.now();
        while (pack.status === OfflinePackStatuses.BUILDING) {
            if (Date.now() - started > BUILD_TIMEOUT_MS) throw new Error("The pack is taking longer than expected. It will be ready to download from Offline areas.");
            setProgress(id, { phase: PackDownloadPhases.BUILDING, done: 0, total: pack.place_count });
            await sleep(POLL_MS);
            pack = await getOfflinePack(id);
        }
        if (pack.status === OfflinePackStatuses.FAILED) throw new Error(pack.error ? "The pack couldn't be prepared. Try updating it." : "The pack couldn't be prepared.");

        const places: OfflinePackPlace[] = [];
        const conversations = new Map<string, OfflinePackConversation>();
        let lists: unknown[] | undefined;
        let cursor: string | undefined;
        setProgress(id, { phase: PackDownloadPhases.DOWNLOADING, done: 0, total: pack.place_count });
        do {
            const page = await getOfflinePackData(id, cursor);
            places.push(...page.places);
            page.conversations.forEach((c) => conversations.set(c.id, c));
            if (page.lists) lists = page.lists;
            setProgress(id, { phase: PackDownloadPhases.DOWNLOADING, done: places.length, total: page.meta.total });
            cursor = page.meta.next_cursor ?? undefined;
        } while (cursor);

        setProgress(id, { phase: PackDownloadPhases.SAVING, done: places.length, total: places.length });
        const stored: StoredPack = {
            id,
            name: pack.name,
            saved_at: new Date().toISOString(),
            built_at: pack.built_at,
            expires_at: pack.expires_at,
            places,
            conversations: [...conversations.values()],
            size_bytes: 0,
        };
        stored.size_bytes = new Blob([JSON.stringify(stored)]).size;
        await saveStoredPack(stored);
        await requestPersistentStorage();
        // Lists come with the pack so the Saved screen works offline too.
        if (lists) qc.setQueryData(LISTS_KEY, lists);
        setProgress(id, null);
        toast({ title: "Available offline", description: `${pack.name} · ${places.length} place${places.length === 1 ? "" : "s"} saved on this device.` });
    } catch (error) {
        const message = (error as Error).message || "The download didn't finish.";
        setProgress(id, { phase: PackDownloadPhases.FAILED, done: 0, total: 0, error: message });
        toast({ title: `Could not download “${name}”`, description: message, variant: "error" });
    } finally {
        running.delete(id);
        qc.invalidateQueries({ queryKey: OFFLINE_PACKS_KEY });
    }
};

/** Starts (or resumes) fetching a server pack onto this device. */
export const useStartPackDownload = () => {
    const qc = useQueryClient();
    return useCallback((id: string) => void runPackDownload(qc, id), [qc]);
};

// ───────────── Queries ─────────────

const toSummary = (p: StoredPack): LocalPackSummary => ({
    id: p.id,
    name: p.name,
    saved_at: p.saved_at,
    built_at: p.built_at,
    expires_at: p.expires_at,
    place_count: p.places.length,
    conversation_count: p.conversations.length,
    size_bytes: p.size_bytes,
});

/** Server packs merged with the packs saved on this device (only the latter when offline). */
export const useOfflinePacks = () =>
    useQuery({
        queryKey: OVERVIEW_KEY,
        queryFn: async (): Promise<OfflinePacksOverview> => {
            const locals = (await getStoredPacks()).map(toSummary);
            let server: OfflinePackListResponse | null = null;
            if (onlineManager.isOnline()) {
                try {
                    server = await getOfflinePacks();
                } catch (error) {
                    if (!locals.length) throw error;
                }
            }
            const now = Date.now();
            const localById = new Map(locals.map((l) => [l.id, l]));
            const entries: OfflinePackEntry[] = (server?.data ?? []).map((s) => {
                const local = localById.get(s.id) ?? null;
                localById.delete(s.id);
                return { id: s.id, name: s.name, server: s, local, expired: s.expired || (!!local?.expires_at && new Date(local.expires_at).getTime() < now) };
            });
            for (const local of [...localById.values()].sort((a, b) => b.saved_at.localeCompare(a.saved_at))) {
                // A copy whose server record is gone (deleted elsewhere or purged) is still usable here.
                entries.push({ id: local.id, name: local.name, server: null, local, expired: !!local.expires_at && new Date(local.expires_at).getTime() < now });
            }
            return {
                entries,
                local_bytes: locals.reduce((sum, l) => sum + l.size_bytes, 0),
                max_packs: server?.meta.max_packs ?? 10,
                server_loaded: !!server,
            };
        },
        staleTime: 10_000,
        refetchInterval: (query) => (query.state.data?.entries.some((e) => e.server?.status === OfflinePackStatuses.BUILDING) ? 5000 : false),
    });

/** Place count and estimated size for an area / list before downloading. */
export const useOfflinePackPreview = (input: PackSourceInput | null) =>
    useQuery({
        queryKey: [...OFFLINE_PACKS_KEY, "preview", input],
        queryFn: () => previewOfflinePack(input!),
        enabled: !!input,
        staleTime: 5 * 60_000,
        gcTime: 10 * 60_000,
        retry: false,
    });

// ───────────── Mutations ─────────────

export const useCreateOfflinePack = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (data: CreatePackInput) => createOfflinePack(data),
        onSuccess: (pack: OfflinePack) => {
            qc.invalidateQueries({ queryKey: OFFLINE_PACKS_KEY });
            toast({ title: "Preparing your offline pack", description: "It downloads automatically when it's ready — you can keep using the app." });
            void runPackDownload(qc, pack.id);
        },
        onError: (error: Error) => {
            toast({ title: "Could not start the download", description: error.message, variant: "error" });
        },
    });
};

export const useRefreshOfflinePack = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => refreshOfflinePack(id),
        onSuccess: (pack: OfflinePack) => {
            qc.invalidateQueries({ queryKey: OFFLINE_PACKS_KEY });
            toast({ title: "Updating offline pack", description: `${pack.name} is being refreshed with the latest content.` });
            void runPackDownload(qc, pack.id);
        },
        onError: (error: Error) => {
            toast({ title: "Could not update the pack", description: error.message, variant: "error" });
        },
    });
};

export const useDeleteOfflinePack = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async ({ id, onServer }: { id: string; onServer: boolean }): Promise<{ serverDeleted: boolean }> => {
            let serverDeleted = false;
            if (onServer && onlineManager.isOnline()) {
                try {
                    await deleteOfflinePack(id);
                    serverDeleted = true;
                } catch (error) {
                    if (apiErrorStatus(error) !== 404 && (error as { status?: number }).status !== 404) throw error;
                }
            }
            await deleteStoredPack(id);
            setProgress(id, null);
            return { serverDeleted: serverDeleted || !onServer };
        },
        onSuccess: ({ serverDeleted }) => {
            qc.invalidateQueries({ queryKey: OFFLINE_PACKS_KEY });
            toast({ title: "Offline pack deleted", description: serverDeleted ? undefined : "Removed from this device.", duration: 2000 });
        },
        onError: (error: Error) => {
            toast({ title: "Could not delete the pack", description: error.message, variant: "error" });
        },
    });
};
