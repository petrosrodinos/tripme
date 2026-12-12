import { lazy, Suspense } from "react";
import { Link, Navigate, Route, Routes as RouterRoutes } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/layout/logo";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { Routes } from "@/routes/routes";
import { PageSkeleton } from "./components/page-skeleton";

const AgenciesPage = lazy(() => import("./pages/agencies-list"));
const AgencyPage = lazy(() => import("./pages/agency-detail"));
const TripPage = lazy(() => import("./pages/trip-detail"));

const relative = (path: string) => path.slice(Routes.agency.root.length + 1);

/**
 * Agency console (spec §12.7), outside the app shell: a desktop-first workspace where agencies
 * manage their team and trips, invite travellers and follow headcounts. Guides use the live map
 * of each group in the app itself.
 */
export default function AgencySection() {
    usePageMetadata({ title: "Agency console" });
    return (
        <div className="fixed inset-0 overflow-y-auto bg-canvas text-ink">
            <header className="sticky top-0 z-20 border-b border-hairline bg-canvas/95 pt-safe backdrop-blur">
                <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 md:px-6">
                    <Link to={Routes.agency.root} className="flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-primary">
                        <Logo size={28} withWordmark />
                        <span className="rounded-full bg-surface-card px-2 py-0.5 text-xs font-semibold text-muted-text">Agencies</span>
                    </Link>
                    <Button variant="ghost" asChild className="-mr-2 gap-1.5 px-3">
                        <Link to={Routes.explore}>
                            <ArrowLeft className="size-[18px]" /> <span className="hidden sm:inline">Back to app</span>
                            <span className="sm:hidden">App</span>
                        </Link>
                    </Button>
                </div>
            </header>
            <main className="mx-auto max-w-7xl px-4 pb-16 pt-6 md:px-6">
                <Suspense fallback={<PageSkeleton />}>
                    <RouterRoutes>
                        <Route index element={<AgenciesPage />} />
                        <Route path={relative(Routes.agency.trip(":tripId"))} element={<TripPage />} />
                        <Route path=":agencyId" element={<AgencyPage />} />
                        <Route path="*" element={<Navigate to={Routes.agency.root} replace />} />
                    </RouterRoutes>
                </Suspense>
            </main>
        </div>
    );
}
