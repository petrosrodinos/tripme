import { useEffect } from "react";
import { BrowserRouter, useNavigate } from "react-router-dom";
import { PersistQueryClientProvider, persistQueryClientSave } from "@tanstack/react-query-persist-client";
import type { Mutation, Query } from "@tanstack/react-query";
import AppRoutes from "./routes";
import { Toaster } from "./components/ui/toaster";
import { RadixPointerEventsGuard } from "./components/providers/radix-pointer-events-guard";
import { TooltipProvider } from "./components/ui/tooltip";
import { queryClient, queryPersister, PERSIST_MAX_AGE } from "./lib/query-client";
import { registerMutationDefaults } from "./lib/mutation-defaults";
import { loadOfflinePacks } from "./lib/offline-store";
import { onSessionExpired } from "./config/api/axios";
import { performLocalSignOut } from "./features/auth/hooks/use-auth";
import { useApplyTheme } from "./hooks/use-theme";
import { useMe } from "@/features/users/hooks/use-users";
import { useAuthStore } from "./stores/auth";
import { environments } from "./config/environments";
import { Routes } from "./routes/routes";
import { toast } from "./hooks/use-toast";
import { useCustomDomainApp } from "@/features/my-trips/hooks/use-apply-branding";
import { useNativeApp } from "@/features/native/use-native-app";

registerMutationDefaults(queryClient);
void loadOfflinePacks();

/** Theme, and sign-out when the refresh token is rejected (expired, revoked or reused). */
const SessionEffects = () => {
    useApplyTheme();
    useFlushCacheOnHide();
    const navigate = useNavigate();
    useEffect(() => {
        const unsubscribe = onSessionExpired(() => {
            if (!useAuthStore.getState().isLoggedIn) return;
            void performLocalSignOut();
            toast({ title: "Signed out", description: "Your session ended. Please sign in again." });
            navigate(Routes.auth.sign_in, { replace: true });
        });
        return () => {
            unsubscribe();
        };
    }, [navigate]);
    // Keep the session's role in step with the server (e.g. after promotion to admin).
    const me = useMe();
    const role = me.data?.role;
    useEffect(() => {
        if (role && useAuthStore.getState().user?.role !== role) useAuthStore.getState().updateUser({ role });
    }, [role]);
    return null;
};

const persistOptions = {
    persister: queryPersister,
    maxAge: PERSIST_MAX_AGE,
    buster: environments.APP_VERSION,
    dehydrateOptions: {
        // Agency staff data (customers, travellers' emergency cards) never goes into the device cache.
        shouldDehydrateQuery: (q: Query) => q.state.status === "success" && q.queryKey[0] !== "weather-live" && q.queryKey[0] !== "agency-ws",
        shouldDehydrateMutation: (m: Mutation) => m.state.isPaused,
    },
};

/** Write the cache (incl. changes queued offline) right away when the app is hidden or closed. */
const useFlushCacheOnHide = () => {
    useEffect(() => {
        const flush = () => void persistQueryClientSave({ queryClient, ...persistOptions });
        const onVisibility = () => document.visibilityState === "hidden" && flush();
        window.addEventListener("pagehide", flush);
        document.addEventListener("visibilitychange", onVisibility);
        return () => {
            window.removeEventListener("pagehide", flush);
            document.removeEventListener("visibilitychange", onVisibility);
        };
    }, []);
};

/** On an agency's custom domain: its manifest and icons, signed in or not. In the native apps: push, links, background location. */
function CustomDomainApp() {
    useCustomDomainApp();
    useNativeApp();
    return null;
}

function App() {
    return (
        <BrowserRouter>
            <PersistQueryClientProvider
                client={queryClient}
                persistOptions={persistOptions}
                onSuccess={() => {
                    // Replay changes made offline (saves, notes, visited) once the cache is restored.
                    void queryClient.resumePausedMutations().then(() => queryClient.invalidateQueries());
                }}
            >
                <TooltipProvider delayDuration={300}>
                    <SessionEffects />
                    <CustomDomainApp />
                    <AppRoutes />
                    <Toaster />
                    <RadixPointerEventsGuard />
                </TooltipProvider>
            </PersistQueryClientProvider>
        </BrowserRouter>
    );
}

export default App;
