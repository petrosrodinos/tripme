import axiosInstance, { toApiError } from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";

export interface PushConfig {
    enabled: boolean;
    public_key: string | null;
}

export interface SavePushSubscriptionInput {
    endpoint: string;
    keys: { p256dh: string; auth: string };
    lat?: number;
    lng?: number;
}

export const getPushConfig = async (): Promise<PushConfig> => {
    try {
        return (await axiosInstance.get(ApiRoutes.notifications.config)).data;
    } catch (error) {
        throw toApiError(error, "Notifications are unavailable right now.");
    }
};

/** Coordinates are rounded to ≈ 1 km here; the server keeps only the ≈ 10 km weather area. */
export const savePushSubscription = async (input: SavePushSubscriptionInput): Promise<void> => {
    try {
        const body = { ...input, lat: input.lat != null ? Number(input.lat.toFixed(2)) : undefined, lng: input.lng != null ? Number(input.lng.toFixed(2)) : undefined };
        await axiosInstance.post(ApiRoutes.notifications.subscriptions, body);
    } catch (error) {
        throw toApiError(error, "Couldn't turn on notifications.");
    }
};

export const deletePushSubscription = async (endpoint: string): Promise<void> => {
    try {
        await axiosInstance.delete(ApiRoutes.notifications.subscriptions, { data: { endpoint } });
    } catch (error) {
        throw toApiError(error, "Couldn't turn off notifications.");
    }
};

export const sendTestPush = async (): Promise<{ devices: number; sent: number }> => {
    try {
        return (await axiosInstance.post(ApiRoutes.notifications.test)).data;
    } catch (error) {
        throw toApiError(error, "Couldn't send a test notification.");
    }
};
