import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { computeRoute, createRoute, deleteRoute, getRoutePois, getRouteSchedule, getSavedRoute, getSavedRoutes, getScheduleFix, updateRoute } from "../services/routes.services";
import type { ComputeRouteInput, RoutePoisInput, SavedRoutesQuery, SaveRouteInput, UpdateRouteInput } from "../interfaces/routes.interfaces";
import { RouteKinds } from "../interfaces/routes.interfaces";
import { toast } from "@/hooks/use-toast";
import { vibrate } from "@/lib/haptics";

export const SAVED_ROUTES_KEY = ["saved-routes"] as const;
export const savedRouteKey = (id: string) => ["saved-routes", "detail", id] as const;

/** Route (+ up to 2 alternatives when there are no stops). Re-runs whenever the input changes. */
export const useComputeRoute = (input: ComputeRouteInput | null) =>
    useQuery({
        queryKey: ["route-compute", input],
        queryFn: ({ signal }) => computeRoute(input!, signal),
        enabled: !!input,
        staleTime: 5 * 60_000,
        placeholderData: keepPreviousData,
        retry: 1,
    });

/** POIs within the corridor, ordered along the route. */
export const useRoutePois = (input: RoutePoisInput | null) =>
    useQuery({
        queryKey: ["route-pois", input],
        queryFn: ({ signal }) => getRoutePois(input!, signal),
        enabled: !!input,
        staleTime: 10 * 60_000,
        placeholderData: keepPreviousData,
        retry: 1,
    });

/** Arrival / leave times and opening-hours status per stop (§3.8). */
export const useRouteSchedule = (input: ComputeRouteInput | null) =>
    useQuery({
        queryKey: ["route-schedule", input],
        queryFn: ({ signal }) => getRouteSchedule(input!, signal),
        enabled: !!input && !!input.stops?.length,
        staleTime: 2 * 60_000,
        placeholderData: keepPreviousData,
        retry: 1,
    });

/** Suggested "Fix" for timing issues; fetched when the fix dialog opens. */
export const useScheduleFix = (input: ComputeRouteInput | null, enabled: boolean) =>
    useQuery({
        queryKey: ["route-schedule-fix", input],
        queryFn: ({ signal }) => getScheduleFix(input!, signal),
        enabled: enabled && !!input && !!input.stops?.length,
        staleTime: 60_000,
        retry: 0,
    });

export const useSavedRoutes = (query: SavedRoutesQuery = {}) =>
    useInfiniteQuery({
        queryKey: [...SAVED_ROUTES_KEY, "list", query],
        queryFn: ({ pageParam }) => getSavedRoutes({ ...query, cursor: pageParam }),
        initialPageParam: null as string | null,
        getNextPageParam: (last) => last.meta.next_cursor,
        staleTime: 60_000,
    });

export const useSavedRoute = (id: string | null) =>
    useQuery({ queryKey: savedRouteKey(id ?? ""), queryFn: () => getSavedRoute(id!), enabled: !!id, staleTime: 60_000 });

export const useCreateRoute = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (input: SaveRouteInput) => createRoute(input),
        onSuccess: (route) => {
            queryClient.invalidateQueries({ queryKey: SAVED_ROUTES_KEY });
            vibrate(10);
            toast({ title: route.kind === RouteKinds.DAY_PLAN ? "Plan saved" : "Route saved", description: route.name, duration: 2000 });
        },
        onError: (error: Error) => {
            toast({ title: "Couldn't save", description: error.message, variant: "error" });
        },
    });
};

export const useUpdateRoute = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ id, input }: { id: string; input: UpdateRouteInput }) => updateRoute(id, input),
        onSuccess: (route) => {
            queryClient.invalidateQueries({ queryKey: SAVED_ROUTES_KEY });
            toast({ title: "Changes saved", description: route.name, duration: 2000 });
        },
        onError: (error: Error) => {
            toast({ title: "Couldn't save changes", description: error.message, variant: "error" });
        },
    });
};

export const useDeleteRoute = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => deleteRoute(id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: SAVED_ROUTES_KEY });
            toast({ title: "Deleted", duration: 1500 });
        },
        onError: (error: Error) => {
            toast({ title: "Couldn't delete", description: error.message, variant: "error" });
        },
    });
};
