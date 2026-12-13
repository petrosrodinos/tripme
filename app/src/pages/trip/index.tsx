import { lazy, Suspense } from "react";
import { Navigate, Route, Routes as RouterRoutes } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { Routes } from "@/routes/routes";

const TripViewPage = lazy(() => import("./pages/trip-view"));
const TripRecapPage = lazy(() => import("./pages/trip-recap"));

const PanelFallback = () => (
    <div className="flex flex-col gap-3 px-4 pt-4 md:px-6 md:pt-5">
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="mt-4 h-24 w-full" />
        <Skeleton className="h-12 w-full" />
    </div>
);

/** A traveller's agency trip (mounted at /trip/*): the trip, and its recap afterwards. */
export default function TripSection() {
    return (
        <Suspense fallback={<PanelFallback />}>
            <RouterRoutes>
                <Route path=":tripId" element={<TripViewPage />} />
                <Route path=":tripId/recap" element={<TripRecapPage />} />
                <Route path="*" element={<Navigate to={Routes.groups.root} replace />} />
            </RouterRoutes>
        </Suspense>
    );
}
