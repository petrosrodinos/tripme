import axiosInstance, { toApiError } from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import { getAuthStoreState } from "@/stores/auth";
import type { ChangePasswordInput, Me, Preferences, UpdatePreferencesInput } from "../interfaces/users.interfaces";

export const getMe = async (): Promise<Me> => {
    try {
        const response = await axiosInstance.get(ApiRoutes.me.prefix);
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't load your profile.");
    }
};

export const updateMe = async (data: { display_name?: string; email?: string; phone?: string | null }): Promise<Me> => {
    try {
        const response = await axiosInstance.patch(ApiRoutes.me.prefix, data);
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't update your profile.");
    }
};

export const updatePreferences = async (data: UpdatePreferencesInput): Promise<Preferences> => {
    try {
        const response = await axiosInstance.patch(ApiRoutes.me.preferences, data);
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't save your preferences.");
    }
};

export const changePassword = async (data: ChangePasswordInput): Promise<void> => {
    try {
        // Passing this device's refresh token keeps this session signed in while others are signed out.
        await axiosInstance.post(ApiRoutes.me.password, { ...data, refresh_token: getAuthStoreState().refresh_token ?? undefined });
    } catch (error) {
        throw toApiError(error, "Couldn't change your password.");
    }
};

export const deleteAccount = async (password: string): Promise<void> => {
    try {
        await axiosInstance.delete(ApiRoutes.me.prefix, { data: { password } });
    } catch (error) {
        throw toApiError(error, "Couldn't delete your account.");
    }
};
