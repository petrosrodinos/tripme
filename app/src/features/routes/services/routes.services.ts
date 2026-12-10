import axiosInstance, { toApiError } from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type {
    ComputeRouteInput,
    ComputeRouteResponse,
    RoutePoisInput,
    RoutePoisResponse,
    SavedRoute,
    SavedRoutesQuery,
    SavedRoutesResponse,
    SaveRouteInput,
    ScheduleFixProposal,
    ScheduleResult,
    UpdateRouteInput,
} from "../interfaces/routes.interfaces";

export const computeRoute = async (input: ComputeRouteInput, signal?: AbortSignal): Promise<ComputeRouteResponse> => {
    try {
        const response = await axiosInstance.post(ApiRoutes.routes.compute, input, { signal });
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't find a route.");
    }
};

export const getRoutePois = async (input: RoutePoisInput, signal?: AbortSignal): Promise<RoutePoisResponse> => {
    try {
        const response = await axiosInstance.post(ApiRoutes.routes.pois, input, { signal, timeout: 30000 });
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't load places along the route.");
    }
};

export const getRouteSchedule = async (input: ComputeRouteInput, signal?: AbortSignal): Promise<ScheduleResult> => {
    try {
        const response = await axiosInstance.post(ApiRoutes.routes.schedule, input, { signal, timeout: 30000 });
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't check opening hours.");
    }
};

export const getScheduleFix = async (input: ComputeRouteInput, signal?: AbortSignal): Promise<ScheduleFixProposal> => {
    try {
        const response = await axiosInstance.post(ApiRoutes.routes.schedule_fix, input, { signal, timeout: 30000 });
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't find a better schedule.");
    }
};

export const getSavedRoutes = async (query: SavedRoutesQuery & { cursor?: string | null }): Promise<SavedRoutesResponse> => {
    try {
        const response = await axiosInstance.get(ApiRoutes.routes.prefix, {
            params: { limit: query.limit ?? 20, ...(query.kind ? { kind: query.kind } : {}), ...(query.cursor ? { cursor: query.cursor } : {}) },
        });
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't load your saved routes.");
    }
};

export const getSavedRoute = async (id: string): Promise<SavedRoute> => {
    try {
        const response = await axiosInstance.get(ApiRoutes.routes.detail(id));
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't open this route.");
    }
};

export const createRoute = async (input: SaveRouteInput): Promise<SavedRoute> => {
    try {
        const response = await axiosInstance.post(ApiRoutes.routes.prefix, input);
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't save the route.");
    }
};

export const updateRoute = async (id: string, input: UpdateRouteInput): Promise<SavedRoute> => {
    try {
        const response = await axiosInstance.patch(ApiRoutes.routes.detail(id), input);
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't update the route.");
    }
};

export const deleteRoute = async (id: string): Promise<{ message: string }> => {
    try {
        const response = await axiosInstance.delete(ApiRoutes.routes.detail(id));
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't delete the route.");
    }
};
