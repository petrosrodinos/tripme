import { QueryClient } from "@tanstack/react-query";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { del, get, set } from "idb-keyval";
import { apiErrorStatus } from "@/config/api/axios";

export const PERSIST_MAX_AGE = 30 * 24 * 3600_000;
export const PERSIST_KEY = "tripme-query-cache";

export const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            networkMode: "offlineFirst",
            refetchOnWindowFocus: false,
            gcTime: PERSIST_MAX_AGE,
            staleTime: 60_000,
            retry: (count, error) => {
                const status = apiErrorStatus(error) ?? (error as { status?: number })?.status ?? null;
                if (status && status >= 400 && status < 500) return false;
                return count < 2;
            },
        },
        mutations: {
            networkMode: "online",
        },
    },
});

export const queryPersister = createAsyncStoragePersister({
    storage: {
        getItem: async (key) => (await get<string>(key)) ?? null,
        setItem: (key, value) => set(key, value),
        removeItem: (key) => del(key),
    },
    key: PERSIST_KEY,
    throttleTime: 500,
});

/** Removes every cached query and queued mutation, in memory and in IndexedDB (logout). */
export const clearPersistedCache = async () => {
    queryClient.clear();
    await del(PERSIST_KEY);
};
