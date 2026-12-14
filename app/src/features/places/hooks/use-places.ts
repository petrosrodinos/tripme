import { useEffect, useRef, useState } from "react";
import { keepPreviousData, onlineManager, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
    autocompletePlaces,
    getNearbyPlaces,
    getPlaceDetails,
    identifyPlace,
    lookupPlaceAddress,
    resolvePlace,
    searchPlaces,
    type IdentifyInput,
} from "../services/places.services";
import type { LatLng, NearbyQuery, PlaceDetails, SummaryLength, SummaryResult } from "../interfaces/places.interfaces";
import { offlineNearby, packPlaceToDetails } from "../utils/offline-places.utils";
import { offlinePlace, offlinePlaces } from "@/lib/offline-store";
import { ApiError } from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import { streamSse } from "@/lib/sse";
import { toast } from "@/hooks/use-toast";

const round = (n: number, d = 4) => Number(n.toFixed(d));

export const placeKey = (id: string) => ["places", id] as const;
export const summaryKey = (id: string, lang: string, length: SummaryLength) => ["places", id, "summary", lang, length] as const;

const isNetworkFailure = (error: unknown) => error instanceof ApiError && error.status === null;

/** Merged nearby POIs. Offline (or when the network fails) results come from downloaded packs. */
export const useNearbyPlaces = (query: NearbyQuery | null) => {
    const key = query ? { ...query, lat: round(query.lat, 3), lng: round(query.lng, 3), categories: [...query.categories].sort() } : null;
    return useQuery({
        queryKey: ["places", "nearby", key],
        queryFn: async () => {
            const q = query!;
            if (!onlineManager.isOnline()) return offlineNearby(await offlinePlaces(), q);
            try {
                return await getNearbyPlaces(q);
            } catch (error) {
                if (isNetworkFailure(error)) {
                    const places = await offlinePlaces();
                    if (places.length) return offlineNearby(places, q);
                }
                throw error;
            }
        },
        enabled: !!query,
        placeholderData: keepPreviousData,
        staleTime: 5 * 60_000,
        gcTime: 24 * 3600_000,
    });
};

export const usePlaceDetails = (id: string | null, lang: string, from: LatLng | null) => {
    return useQuery({
        queryKey: placeKey(id ?? ""),
        queryFn: async (): Promise<PlaceDetails> => {
            const loadOffline = async () => {
                const p = await offlinePlace(id!);
                return p ? packPlaceToDetails(p, from) : null;
            };
            if (!onlineManager.isOnline()) {
                const offline = await loadOffline();
                if (offline) return offline;
            }
            try {
                return await getPlaceDetails(id!, lang, from);
            } catch (error) {
                if (isNetworkFailure(error)) {
                    const offline = await loadOffline();
                    if (offline) return offline;
                }
                throw error;
            }
        },
        enabled: !!id,
        staleTime: 10 * 60_000,
    });
};

export interface SummaryStreamState {
    phase: "idle" | "loading" | "generating" | "done" | "error";
    text: string;
    result: SummaryResult | null;
    status: string | null;
    error: string | null;
}

/**
 * AI summary: cached copies come back instantly; first-time generation streams in (§3.4).
 * The final result is cached under the summary query key (persisted for offline use).
 */
export const usePlaceSummary = (placeId: string | null, lang: string, length: SummaryLength, { enabled = true, offlineFallback }: { enabled?: boolean; offlineFallback?: SummaryResult | null } = {}) => {
    const queryClient = useQueryClient();
    const [state, setState] = useState<SummaryStreamState>({ phase: "idle", text: "", result: null, status: null, error: null });
    const [attempt, setAttempt] = useState(0);
    const fallbackRef = useRef(offlineFallback);
    fallbackRef.current = offlineFallback;

    useEffect(() => {
        if (!placeId || !enabled) {
            setState({ phase: "idle", text: "", result: null, status: null, error: null });
            return;
        }
        const key = summaryKey(placeId, lang, length);
        const cached = queryClient.getQueryData<SummaryResult>(key);
        if (cached && cached.status === "READY") {
            setState({ phase: "done", text: cached.content ?? "", result: cached, status: null, error: null });
            return;
        }
        if (!onlineManager.isOnline()) {
            const fb = fallbackRef.current;
            if (fb) setState({ phase: "done", text: fb.content ?? "", result: fb, status: null, error: null });
            else setState({ phase: "error", text: "", result: null, status: null, error: "Summaries need a connection unless the place is in an offline pack." });
            return;
        }
        const controller = new AbortController();
        let text = "";
        setState({ phase: "loading", text: "", result: null, status: null, error: null });
        streamSse(ApiRoutes.places.summary(placeId), {
            query: { lang, length, stream: true },
            signal: controller.signal,
            onEvent: ({ event, data }) => {
                if (event === "status") setState((s) => ({ ...s, phase: "generating", status: data?.status ?? null }));
                else if (event === "delta") {
                    text += data?.text ?? "";
                    setState((s) => ({ ...s, phase: "generating", text }));
                } else if (event === "done") {
                    const result = data as SummaryResult;
                    if (result.status === "READY") queryClient.setQueryData(key, result);
                    setState({ phase: "done", text: result.content ?? text, result, status: null, error: null });
                } else if (event === "error") {
                    setState((s) => ({ ...s, phase: "error", error: data?.message ?? "Summary isn't available right now." }));
                }
            },
        }).catch((error: Error) => {
            if (controller.signal.aborted) return;
            const fb = fallbackRef.current;
            if (fb) setState({ phase: "done", text: fb.content ?? "", result: fb, status: null, error: null });
            else setState((s) => ({ ...s, phase: "error", error: error.message }));
        });
        return () => controller.abort();
    }, [placeId, lang, length, enabled, attempt, queryClient]);

    return { ...state, retry: () => setAttempt((a) => a + 1) };
};

export const useSearchPlaces = (q: string, lang: string, near: LatLng | null) => {
    const trimmed = q.trim();
    return useQuery({
        queryKey: ["places", "search", trimmed.toLowerCase(), lang, near ? [round(near.lat, 2), round(near.lng, 2)] : null],
        queryFn: () => searchPlaces(trimmed, lang, near),
        enabled: trimmed.length >= 2,
        staleTime: 10 * 60_000,
        gcTime: 10 * 60_000,
        placeholderData: keepPreviousData,
    });
};

export const useAutocomplete = (input: string, lang: string, sessionToken: string, near: LatLng | null) => {
    const trimmed = input.trim();
    return useQuery({
        queryKey: ["places", "autocomplete", trimmed.toLowerCase(), lang, near ? [round(near.lat, 2), round(near.lng, 2)] : null],
        queryFn: () => autocompletePlaces(trimmed, lang, sessionToken, near),
        enabled: trimmed.length >= 2,
        staleTime: 5 * 60_000,
        gcTime: 5 * 60_000,
        placeholderData: keepPreviousData,
    });
};

export const useResolvePlace = () => {
    return useMutation({
        mutationFn: ({ googlePlaceId, lang }: { googlePlaceId: string; lang: string }) => resolvePlace(googlePlaceId, lang),
        onSuccess: () => {
            /* The caller navigates; nothing else to refresh. */
        },
        onError: (error: Error) => {
            toast({ title: "Couldn't open that place", description: error.message, variant: "error" });
        },
    });
};

/** Name, address and coordinates of a suggestion picked in a form. */
export const useLookupPlaceAddress = () =>
    useMutation({
        mutationFn: ({ googlePlaceId, lang, local }: { googlePlaceId: string; lang: string; local?: boolean }) => lookupPlaceAddress(googlePlaceId, lang, local),
        onError: (error: Error) => toast({ title: "Couldn't use that place", description: error.message, variant: "error" }),
    });

export const useIdentifyPlace = () => {
    return useMutation({
        mutationFn: ({ input, signal }: { input: IdentifyInput; signal?: AbortSignal }) => identifyPlace(input, signal),
        onSuccess: (result) => {
            if (result.result === "match") toast({ title: "Identified from your photo", duration: 2000 });
        },
        onError: (error: Error) => {
            if (error.name === "CanceledError") return;
            toast({ title: "Photo lookup failed", description: error.message, variant: "error" });
        },
    });
};
