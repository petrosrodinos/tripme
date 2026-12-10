import axiosInstance, { toApiError } from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type { CreatePackInput, OfflinePack, OfflinePackListResponse, PackDataPage, PackPreview, PackSourceInput } from "../interfaces/offline-packs.interfaces";

export const previewOfflinePack = async (data: PackSourceInput): Promise<PackPreview> => {
    try {
        const response = await axiosInstance.post(ApiRoutes.offline_packs.preview, data);
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't estimate this area.");
    }
};

export const getOfflinePacks = async (): Promise<OfflinePackListResponse> => {
    try {
        const response = await axiosInstance.get(ApiRoutes.offline_packs.prefix);
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't load your offline packs.");
    }
};

export const getOfflinePack = async (id: string): Promise<OfflinePack> => {
    try {
        const response = await axiosInstance.get(ApiRoutes.offline_packs.detail(id));
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't check the offline pack.");
    }
};

export const createOfflinePack = async (data: CreatePackInput): Promise<OfflinePack> => {
    try {
        const response = await axiosInstance.post(ApiRoutes.offline_packs.prefix, data);
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't start the download.");
    }
};

export const refreshOfflinePack = async (id: string): Promise<OfflinePack> => {
    try {
        const response = await axiosInstance.post(ApiRoutes.offline_packs.refresh(id));
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't update the offline pack.");
    }
};

export const getOfflinePackData = async (id: string, cursor?: string): Promise<PackDataPage> => {
    try {
        const response = await axiosInstance.get(ApiRoutes.offline_packs.data(id), { params: { cursor } });
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't download the offline pack.");
    }
};

export const deleteOfflinePack = async (id: string): Promise<void> => {
    try {
        await axiosInstance.delete(ApiRoutes.offline_packs.detail(id));
    } catch (error) {
        throw toApiError(error, "Couldn't delete the offline pack.");
    }
};
