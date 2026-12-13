import { lazy, Suspense, type ReactNode } from "react";
import { Link, Navigate, Route, Routes as RouterRoutes, useParams } from "react-router-dom";
import { ArrowLeft, Map as MapIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Logo } from "@/components/layout/logo";
import { useTrip } from "@/features/agencies/hooks/use-agencies";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { Routes } from "@/routes/routes";
import { PageSkeleton } from "./components/page-skeleton";
import AgencyLayout from "./layout/agency-layout";

const AgenciesPage = lazy(() => import("./pages/agencies-list"));
const OverviewPage = lazy(() => import("./pages/overview"));
const TripsPage = lazy(() => import("./pages/trips"));
const TripPage = lazy(() => import("./pages/trip-detail"));
const CustomersPage = lazy(() => import("./pages/customers"));
const CustomerPage = lazy(() => import("./pages/customer-detail"));
const AlertsPage = lazy(() => import("./pages/alerts"));
const PartnersPage = lazy(() => import("./pages/partners"));
const GuidePage = lazy(() => import("./pages/guide"));
const TeamPage = lazy(() => import("./pages/team"));
const SettingsPage = lazy(() => import("./pages/settings"));

const page = (el: ReactNode) => <Suspense fallback={<PageSkeleton />}>{el}</Suspense>;

/**
 * Agency console (spec §12.7), outside the app shell: the list of my agencies, then each agency's
 * dashboard (overview, trips, customers, alerts, partners, AI guide, team, settings). Guides use the
 * live map of each group in the app itself.
 */
export default function AgencySection() {
    usePageMetadata({ title: "Agency console" });
    return (
        <div className="fixed inset-0 overflow-y-auto bg-canvas text-ink">
            <RouterRoutes>
                <Route index element={<ListFrame>{page(<AgenciesPage />)}</ListFrame>} />
                <Route path="trips/:tripId" element={<LegacyTripRedirect />} />
                <Route path=":agencyId" element={<AgencyLayout />}>
                    <Route index element={page(<OverviewPage />)} />
                    <Route path="trips" element={page(<TripsPage />)} />
                    <Route path="trips/:tripId" element={page(<TripPage />)} />
                    <Route path="customers" element={page(<CustomersPage />)} />
                    <Route path="customers/:customerId" element={page(<CustomerPage />)} />
                    <Route path="alerts" element={page(<AlertsPage />)} />
                    <Route path="partners" element={page(<PartnersPage />)} />
                    <Route path="guide" element={page(<GuidePage />)} />
                    <Route path="team" element={page(<TeamPage />)} />
                    <Route path="settings" element={page(<SettingsPage />)} />
                    <Route path="*" element={<Navigate to="." replace />} />
                </Route>
                <Route path="*" element={<Navigate to={Routes.agency.root} replace />} />
            </RouterRoutes>
        </div>
    );
}

/** "Your agencies": a plain page with the app's header. */
function ListFrame({ children }: { children: ReactNode }) {
    return (
        <>
            <header className="sticky top-0 z-20 border-b border-hairline bg-canvas/95 pt-safe backdrop-blur">
                <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 md:px-6">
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
            <main className="mx-auto max-w-6xl px-4 pb-16 pt-6 md:px-6">{children}</main>
        </>
    );
}

/** Old links (/agency/trips/:id, e.g. in notifications) open the trip inside its agency's dashboard. */
function LegacyTripRedirect() {
    const { tripId = "" } = useParams();
    const trip = useTrip(tripId);
    if (trip.data) return <Navigate to={Routes.agency.agency_trip(trip.data.organization.id, trip.data.id)} replace />;
    if (trip.isPending) return <PageSkeleton />;
    return (
        <ListFrame>
            <EmptyState icon={MapIcon} title="Couldn't open this trip" description={trip.error?.message} action={<Button asChild><Link to={Routes.agency.root}>Your agencies</Link></Button>} />
        </ListFrame>
    );
}
