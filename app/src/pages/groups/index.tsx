import { lazy, Suspense } from "react";
import { Navigate, Route, Routes as RouterRoutes } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { Routes } from "@/routes/routes";

const GroupsListPage = lazy(() => import("./pages/groups-list"));
const GroupDetailPage = lazy(() => import("./pages/group-detail"));

const PanelFallback = () => (
    <div className="flex flex-col gap-3 px-4 pt-4 md:px-6 md:pt-5">
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="mt-4 h-12 w-full" />
        <Skeleton className="h-12 w-full" />
    </div>
);

/** Groups tab (mounted at /groups/*): my groups and invites, and one group. */
export default function GroupsSection() {
    return (
        <Suspense fallback={<PanelFallback />}>
            <RouterRoutes>
                <Route index element={<GroupsListPage />} />
                <Route path=":id" element={<GroupDetailPage />} />
                <Route path="*" element={<Navigate to={Routes.groups.root} replace />} />
            </RouterRoutes>
        </Suspense>
    );
}
