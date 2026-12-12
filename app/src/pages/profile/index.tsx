import { lazy, Suspense } from "react";
import { Navigate, Route, Routes as RouterRoutes } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { Routes } from "@/routes/routes";

const SettingsPage = lazy(() => import("./pages/settings"));
const ConversationsPage = lazy(() => import("./pages/conversations"));
const OfflinePage = lazy(() => import("./pages/offline"));
const ProfilePrivacyPage = lazy(() => import("./pages/privacy"));
const AccountPage = lazy(() => import("./pages/account"));
const InstallPage = lazy(() => import("./pages/install"));

const relative = (path: string) => path.slice(Routes.profile.root.length + 1);

const PanelFallback = () => (
    <div className="flex flex-col gap-3 px-4 pt-4 md:px-6 md:pt-5">
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="mt-4 h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
    </div>
);

/** Profile tab: settings, account, conversations, offline areas, privacy and install (mounted at /profile/*). */
export default function ProfileSection() {
    return (
        <Suspense fallback={<PanelFallback />}>
            <RouterRoutes>
                <Route index element={<SettingsPage />} />
                <Route path={relative(Routes.profile.conversations)} element={<ConversationsPage />} />
                <Route path={relative(Routes.profile.offline)} element={<OfflinePage />} />
                <Route path={relative(Routes.profile.privacy)} element={<ProfilePrivacyPage />} />
                <Route path={relative(Routes.profile.account)} element={<AccountPage />} />
                <Route path={relative(Routes.profile.password)} element={<Navigate to={Routes.profile.account} replace />} />
                <Route path={relative(Routes.profile.install)} element={<InstallPage />} />
                <Route path="*" element={<Navigate to={Routes.profile.root} replace />} />
            </RouterRoutes>
        </Suspense>
    );
}
