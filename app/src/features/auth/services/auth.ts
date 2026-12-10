import axiosInstance, { toApiError } from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type { AuthSession } from "@/features/user/interfaces/user.interface";
import type { ResetPasswordInput, SignInUser, SignUpUser } from "../interfaces/auth.interface";

export const signIn = async (data: SignInUser): Promise<AuthSession> => {
    try {
        const response = await axiosInstance.post(ApiRoutes.auth.login, data);
        return response.data;
    } catch (error) {
        throw toApiError(error, "Failed to sign in. Please try again.");
    }
};

export const signUp = async (data: SignUpUser): Promise<AuthSession> => {
    try {
        const response = await axiosInstance.post(ApiRoutes.auth.register, data);
        return response.data;
    } catch (error) {
        throw toApiError(error, "Failed to create your account. Please try again.");
    }
};

export const signOut = async (refresh_token: string): Promise<void> => {
    try {
        await axiosInstance.post(ApiRoutes.auth.logout, { refresh_token });
    } catch {
        // Logging out locally must always succeed; the server session expires on its own.
    }
};

export const forgotPassword = async (email: string): Promise<{ message: string }> => {
    try {
        const response = await axiosInstance.post(ApiRoutes.auth.forgot_password, { email });
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't send the reset email. Please try again.");
    }
};

export const resetPassword = async (data: ResetPasswordInput): Promise<{ message: string }> => {
    try {
        const response = await axiosInstance.post(ApiRoutes.auth.reset_password, data);
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't reset your password. The link may have expired.");
    }
};
