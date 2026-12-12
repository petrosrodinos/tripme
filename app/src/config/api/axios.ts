import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { getAuthStoreState } from "@/stores/auth";
import { environments } from "@/config/environments";
import { ApiRoutes } from "@/config/api/routes";
import type { AuthSession } from "@/features/user/interfaces/user.interface";

const axiosInstance = axios.create({
    baseURL: environments.API_URL,
    headers: { "Content-Type": "application/json" },
});

/** Separate client for the refresh call so it never recurses through the interceptors. */
const refreshClient = axios.create({ baseURL: environments.API_URL, headers: { "Content-Type": "application/json" } });

let refreshing: Promise<string | null> | null = null;
const listeners = new Set<() => void>();

/** Called when the session can no longer be refreshed (the app signs out). */
export const onSessionExpired = (fn: () => void) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
};

/** Rotates the refresh token once for all concurrent callers. Returns the new access token or null. */
export const refreshSession = (): Promise<string | null> => {
    if (refreshing) return refreshing;
    const { refresh_token, setSession } = getAuthStoreState();
    if (!refresh_token) return Promise.resolve(null);
    refreshing = refreshClient
        .post<AuthSession>(ApiRoutes.auth.refresh, { refresh_token })
        .then((res) => {
            setSession(res.data);
            return res.data.access_token;
        })
        .catch((error: AxiosError) => {
            // Only a rejected token ends the session; network errors keep it (offline use).
            if (error.response && [400, 401, 403].includes(error.response.status)) listeners.forEach((fn) => fn());
            return null;
        })
        .finally(() => {
            refreshing = null;
        });
    return refreshing;
};

/** Valid access token, refreshed shortly before it expires. */
export const getAccessToken = async (): Promise<string | null> => {
    const { access_token, expires_at, refresh_token } = getAuthStoreState();
    if (!access_token) return null;
    if (refresh_token && expires_at && expires_at - Date.now() < 30_000 && navigator.onLine) {
        return (await refreshSession()) ?? access_token;
    }
    return access_token;
};

axiosInstance.interceptors.request.use(async (config) => {
    const token = await getAccessToken();
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
});

axiosInstance.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
        const original = error.config as (InternalAxiosRequestConfig & { _retried?: boolean }) | undefined;
        if (error.response?.status === 401 && original && !original._retried && getAuthStoreState().refresh_token) {
            original._retried = true;
            const token = await refreshSession();
            if (token) {
                original.headers.Authorization = `Bearer ${token}`;
                return axiosInstance(original);
            }
        }
        return Promise.reject(error);
    },
);

/** Human-readable message for any API error, including the friendly 429 copy from DESIGN.MD. */
export const apiErrorMessage = (error: unknown, fallback = "Something went wrong. Please try again."): string => {
    if (error instanceof AxiosError) {
        if (!error.response) return navigator.onLine ? "Couldn't reach TripMe. Please try again." : "You're offline — reconnect and try again.";
        if (error.response.status === 429) return "You're going a bit fast — try again in a minute.";
        const data = error.response.data as { message?: string | string[] } | undefined;
        const message = Array.isArray(data?.message) ? data?.message[0] : data?.message;
        if (message && error.response.status < 500) return message;
        return fallback;
    }
    if (error instanceof Error && error.message) return error.message;
    return fallback;
};

export const apiErrorStatus = (error: unknown): number | null => (error instanceof AxiosError ? (error.response?.status ?? null) : null);

/** Machine-readable `code` from the API error body (e.g. "phone_taken"), when there is one. */
export const apiErrorCode = (error: unknown): string | null => {
    if (!(error instanceof AxiosError)) return null;
    const code = (error.response?.data as { code?: unknown } | undefined)?.code;
    return typeof code === "string" ? code : null;
};

/** Re-throws a service error with a readable message but keeps the HTTP status for callers. */
export class ApiError extends Error {
    readonly status: number | null;
    readonly code: string | null;
    constructor(message: string, status: number | null, code: string | null = null) {
        super(message);
        this.status = status;
        this.code = code;
    }
}

export const toApiError = (error: unknown, fallback?: string) => new ApiError(apiErrorMessage(error, fallback), apiErrorStatus(error), apiErrorCode(error));

export default axiosInstance;
