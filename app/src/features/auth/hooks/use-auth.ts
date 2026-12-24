import { useMutation } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router-dom";
import { forgotPassword, resetPassword, signIn, signOut, signUp } from "../services/auth";
import type { ResetPasswordInput, SignInUser, SignUpUser } from "../interfaces/auth.interface";
import { getAuthStoreState, useAuthStore } from "@/stores/auth";
import { getGroupsStoreState } from "@/stores/groups";
import { Routes, returnPathFrom } from "@/routes/routes";
import { toast } from "@/hooks/use-toast";
import { clearPersistedCache } from "@/lib/query-client";
import { clearOfflineData } from "@/lib/offline-store";
import { unregisterNativePush } from "@/features/native/native-push";
import { getAgencyStoreState } from "@/stores/agency";
import { getAgencies } from "@/features/agencies/services/agencies.services";

/** Where to go after signing in / up (see returnPathFrom). */
export const useReturnTo = (): string => returnPathFrom(useLocation().state);

export function useSignin() {
    const setSession = useAuthStore((s) => s.setSession);
    const navigate = useNavigate();
    const returnTo = useReturnTo();
    return useMutation({
        mutationFn: (data: SignInUser) => signIn(data),
        onSuccess: async (session) => {
            await clearPersistedCache();
            setSession(session);
            toast({ title: "Welcome back", duration: 2000 });
            // Nowhere specific to go back to: people with an agency start in its console (it links to Explore).
            const agencies = returnTo === Routes.explore ? await getAgencies().catch(() => []) : [];
            navigate(agencies.length > 0 ? Routes.console.root : returnTo, { replace: true });
        },
        onError: (error: Error) => {
            toast({ title: "Could not sign in", description: error.message, variant: "error" });
        },
    });
}

export function useSignup({
    onError,
    redirectTo,
    afterSignup,
}: {
    onError?: (error: Error) => boolean | void;
    /** Overrides where to go after signing up. */
    redirectTo?: string;
    /** Runs once the new account is signed in, before navigating (e.g. creating its agency). */
    afterSignup?: () => Promise<void>;
} = {}) {
    const setSession = useAuthStore((s) => s.setSession);
    const navigate = useNavigate();
    const returnTo = useReturnTo();
    return useMutation({
        mutationFn: (data: SignUpUser) => signUp(data),
        onSuccess: async (session) => {
            await clearPersistedCache();
            setSession(session);
            toast({ title: "Account created", description: "Welcome to TripMe.", duration: 2500 });
            await afterSignup?.();
            navigate(redirectTo ?? returnTo, { replace: true });
        },
        onError: (error: Error) => {
            // The form can show some errors on a field instead (return true to skip the toast).
            if (onError?.(error)) return;
            toast({ title: "Could not sign up", description: error.message, variant: "error" });
        },
    });
}

/** Clears the session, the persisted cache and offline packs on this device only. */
export const performLocalSignOut = async () => {
    getAuthStoreState().clear();
    getGroupsStoreState().reset();
    getAgencyStoreState().setActiveAgencyId(null);
    await Promise.all([clearPersistedCache(), clearOfflineData()]);
};

export function useSignout() {
    const navigate = useNavigate();
    return useMutation({
        mutationFn: async () => {
            const token = getAuthStoreState().refresh_token;
            // Native apps: this phone stops getting the account's notifications (needs the session, so first).
            await unregisterNativePush();
            if (token) await signOut(token);
            await performLocalSignOut();
        },
        onSuccess: () => {
            toast({ title: "Signed out", duration: 2000 });
            navigate(Routes.auth.sign_in, { replace: true });
        },
        onError: (error: Error) => {
            toast({ title: "Could not sign out", description: error.message, variant: "error" });
        },
    });
}

export function useForgotPassword() {
    return useMutation({
        mutationFn: (email: string) => forgotPassword(email),
        onSuccess: () => {
            toast({ title: "Check your inbox", description: "If an account exists for that email, a reset link is on its way." });
        },
        onError: (error: Error) => {
            toast({ title: "Could not send the email", description: error.message, variant: "error" });
        },
    });
}

export function useResetPassword() {
    const navigate = useNavigate();
    return useMutation({
        mutationFn: (data: ResetPasswordInput) => resetPassword(data),
        onSuccess: () => {
            toast({ title: "Password updated", description: "Sign in with your new password." });
            navigate(Routes.auth.sign_in, { replace: true });
        },
        onError: (error: Error) => {
            toast({ title: "Could not reset password", description: error.message, variant: "error" });
        },
    });
}
