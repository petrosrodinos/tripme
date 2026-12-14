import { lazy, Suspense, type ReactNode } from "react";
import { Navigate, Route, Routes as RouterRoutes } from "react-router-dom";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { Routes } from "@/routes/routes";
import { PageSkeleton } from "./components/page-skeleton";
import AgencyLayout from "./layout/agency-layout";

const OverviewPage = lazy(() => import("./pages/overview"));
const TripsPage = lazy(() => import("./pages/trips"));
const TripPage = lazy(() => import("./pages/trip-detail"));
const CustomersPage = lazy(() => import("./pages/customers"));
const CustomerPage = lazy(() => import("./pages/customer-detail"));
const AlertsPage = lazy(() => import("./pages/alerts"));
const PartnersPage = lazy(() => import("./pages/partners"));
const GuidePage = lazy(() => import("./pages/guide"));
const TeamPage = lazy(() => import("./pages/team"));
const TeamMemberPage = lazy(() => import("./pages/team-member"));
const SettingsPage = lazy(() => import("./pages/settings"));

const page = (el: ReactNode) => <Suspense fallback={<PageSkeleton />}>{el}</Suspense>;

/**
 * Agency console (spec §12.7) at /console, outside the app shell: the active agency's dashboard
 * (overview, trips, customers, alerts, partners, AI guide, team, settings), with a switcher between my
 * agencies. Guides use the live map of each group in the app itself.
 */
export default function ConsoleSection() {
    usePageMetadata({ title: "Agency console" });
    return (
        <div className="fixed inset-0 overflow-y-auto bg-canvas text-ink">
            <RouterRoutes>
                <Route element={<AgencyLayout />}>
                    <Route index element={page(<OverviewPage />)} />
                    <Route path="trips" element={page(<TripsPage />)} />
                    <Route path="trips/:tripId" element={page(<TripPage />)} />
                    <Route path="customers" element={page(<CustomersPage />)} />
                    <Route path="customers/:customerId" element={page(<CustomerPage />)} />
                    <Route path="alerts" element={page(<AlertsPage />)} />
                    <Route path="partners" element={page(<PartnersPage />)} />
                    <Route path="guide" element={page(<GuidePage />)} />
                    <Route path="team" element={page(<TeamPage />)} />
                    <Route path="team/:userId" element={page(<TeamMemberPage />)} />
                    <Route path="settings" element={page(<SettingsPage />)} />
                    <Route path="*" element={<Navigate to={Routes.console.root} replace />} />
                </Route>
            </RouterRoutes>
        </div>
    );
}
