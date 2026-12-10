import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { changePassword, deleteAccount, getMe, updateMe, updatePreferences } from "../services/users.services";
import type { ChangePasswordInput, Me, Preferences, UpdatePreferencesInput } from "../interfaces/users.interfaces";
import { SIGHT_CATEGORIES } from "@/features/places/interfaces/places.interfaces";
import { useAuthStore } from "@/stores/auth";
import { toast } from "@/hooks/use-toast";
import { Routes } from "@/routes/routes";
import { performLocalSignOut } from "@/features/auth/hooks/use-auth";

export const ME_KEY = ["me"] as const;
/** Keys for mutations that can be queued offline and replayed after a restart (see lib/mutation-defaults). */
export const UserMutationKeys = { UPDATE_PREFERENCES: ["me", "preferences", "update"] } as const;

export const DEFAULT_PREFERENCES: Preferences = {
    language: "en",
    units: "METRIC",
    default_travel_mode: "WALK",
    default_radius_m: 1000,
    default_categories: SIGHT_CATEGORIES,
    theme: "SYSTEM",
    proximity_alerts: true,
    rain_alerts: false,
    visit_suggestions: true,
    intro_completed: false,
    supported_languages: ["en", "el", "es", "fr", "de", "it"],
};

export const useMe = () => {
    const isLoggedIn = useAuthStore((s) => s.isLoggedIn);
    return useQuery({ queryKey: ME_KEY, queryFn: getMe, enabled: isLoggedIn, staleTime: 5 * 60_000 });
};

/** Preferences with sensible defaults while the profile is loading or offline. */
export const usePreferences = (): Preferences => {
    const { data } = useMe();
    return data?.preferences ?? DEFAULT_PREFERENCES;
};

export const useUpdatePreferences = ({ silent = false }: { silent?: boolean } = {}) => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationKey: UserMutationKeys.UPDATE_PREFERENCES,
        mutationFn: (data: UpdatePreferencesInput) => updatePreferences(data),
        onMutate: async (data) => {
            await queryClient.cancelQueries({ queryKey: ME_KEY });
            const previous = queryClient.getQueryData<Me>(ME_KEY);
            if (previous) queryClient.setQueryData<Me>(ME_KEY, { ...previous, preferences: { ...previous.preferences, ...data } });
            return { previous };
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ME_KEY });
            if (!silent) toast({ title: "Preferences saved", duration: 1500 });
        },
        onError: (error: Error, _data, context) => {
            if (context?.previous) queryClient.setQueryData(ME_KEY, context.previous);
            toast({ title: "Could not save preferences", description: error.message, variant: "error" });
        },
    });
};

export const useUpdateMe = () => {
    const queryClient = useQueryClient();
    const updateUser = useAuthStore((s) => s.updateUser);
    return useMutation({
        mutationFn: updateMe,
        onSuccess: (me) => {
            queryClient.invalidateQueries({ queryKey: ME_KEY });
            updateUser({ display_name: me.display_name });
            toast({ title: "Profile updated", duration: 1500 });
        },
        onError: (error: Error) => {
            toast({ title: "Could not update profile", description: error.message, variant: "error" });
        },
    });
};

export const useChangePassword = () => {
    return useMutation({
        mutationFn: (data: ChangePasswordInput) => changePassword(data),
        onSuccess: () => {
            toast({ title: "Password changed", description: "Other devices have been signed out." });
        },
        onError: (error: Error) => {
            toast({ title: "Could not change password", description: error.message, variant: "error" });
        },
    });
};

export const useDeleteAccount = () => {
    const navigate = useNavigate();
    return useMutation({
        mutationFn: (password: string) => deleteAccount(password),
        onSuccess: async () => {
            await performLocalSignOut();
            toast({ title: "Account deleted", description: "All your data has been removed." });
            navigate(Routes.auth.sign_in, { replace: true });
        },
        onError: (error: Error) => {
            toast({ title: "Could not delete account", description: error.message, variant: "error" });
        },
    });
};
