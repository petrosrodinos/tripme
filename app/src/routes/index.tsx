import { lazy, Suspense } from "react";
import { Navigate, Route, Routes as RouterRoutes } from "react-router-dom";
import { Routes } from "@/routes/routes";
import ProtectedRoute from "@/routes/protected-route";
import AuthLayout from "@/pages/auth/layout";
import { RoleTypes } from "@/features/user/interfaces/user.interface";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuthStore } from "@/stores/auth";

const loadAppShell = () => import("@/components/layout/app-shell");
const AppShell = lazy(loadAppShell);
const SignIn = lazy(() => import("@/pages/auth/pages/sign-in"));
const SignUp = lazy(() => import("@/pages/auth/pages/sign-up"));
const ForgotPassword = lazy(() => import("@/pages/auth/pages/forgot-password"));
const ResetPassword = lazy(() => import("@/pages/auth/pages/reset-password"));
const Explore = lazy(() => import("@/pages/explore"));
const RoutesSection = lazy(() => import("@/pages/routes"));
const SavedSection = lazy(() => import("@/pages/saved"));
const ProfileSection = lazy(() => import("@/pages/profile"));
const GroupsSection = lazy(() => import("@/pages/groups"));
const TripSection = lazy(() => import("@/pages/trip"));
const JoinPage = lazy(() => import("@/pages/join"));
const AdminSection = lazy(() => import("@/pages/admin"));
const ConsoleSection = lazy(() => import("@/pages/agency"));
const AgencyInvitePage = lazy(() => import("@/pages/agency-invite"));
const LegacyAgencyRedirect = lazy(() => import("@/pages/agency/legacy-redirect"));
const PrivacyPage = lazy(() => import("@/pages/privacy"));
const LandingPage = lazy(() => import("@/pages/landing"));

const PageFallback = () => (
    <div className="flex flex-col gap-3 p-6">
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-2/3" />
    </div>
);

/** Shown while the app shell chunk loads: same frame as the shell so the screen never flashes empty. */
const ShellFallback = () => (
    <div className="flex h-dvh w-full flex-col-reverse bg-canvas md:flex-row" aria-busy="true">
        <div className="h-16 flex-none border-t border-hairline bg-canvas md:h-auto md:w-[72px] md:border-t-0 md:border-r" />
        <div className="hidden flex-none border-r border-hairline p-6 md:block md:w-[360px] lg:w-[400px] 2xl:w-[440px]">
            <Skeleton className="h-11 w-full rounded-full" />
            <Skeleton className="mt-6 h-4 w-1/2" />
            <Skeleton className="mt-3 h-4 w-2/3" />
        </div>
        <div className="flex-1 bg-surface-soft" />
    </div>
);

// Start fetching the shell as soon as the router mounts, so signing in doesn't wait on it.
if (typeof window !== "undefined") (window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 1)))(() => void loadAppShell());

export default function AppRoutes() {
    return (
        <Suspense fallback={<ShellFallback />}>
            <RouterRoutes>
                <Route
                    path={Routes.auth.root}
                    element={
                        <ProtectedRoute loggedIn={false}>
                            <AuthLayout />
                        </ProtectedRoute>
                    }
                >
                    <Route path="sign-in" element={<SignIn />} />
                    <Route path="sign-up" element={<SignUp />} />
                    <Route path="forgot-password" element={<ForgotPassword />} />
                    <Route index element={<Navigate to={Routes.auth.sign_in} replace />} />
                </Route>
                {/* Reset and agency invite links work whether or not this device is signed in. */}
                <Route element={<AuthLayout />}>
                    <Route path={Routes.auth.reset_password} element={<ResetPassword />} />
                    <Route path={Routes.agency.invite(":token")} element={<AgencyInvitePage />} />
                </Route>

                <Route path={Routes.privacy} element={<PrivacyPage />} />

                <Route
                    path={`${Routes.console.root}/*`}
                    element={
                        <ProtectedRoute loggedIn>
                            <ConsoleSection />
                        </ProtectedRoute>
                    }
                />
                <Route path={`${Routes.agency.legacy_root}/*`} element={<LegacyAgencyRedirect />} />

                <Route
                    path={`${Routes.admin.root}/*`}
                    element={
                        <ProtectedRoute loggedIn requiredRoles={[RoleTypes.ADMIN]}>
                            <AdminSection />
                        </ProtectedRoute>
                    }
                />

                <Route
                    element={
                        <ProtectedRoute loggedIn>
                            <AppShell />
                        </ProtectedRoute>
                    }
                >
                    <Route path={Routes.explore} element={<Suspense fallback={<PageFallback />}><Explore /></Suspense>} />
                    <Route path={`${Routes.routes.root}/*`} element={<Suspense fallback={<PageFallback />}><RoutesSection /></Suspense>} />
                    <Route path={`${Routes.saved.root}/*`} element={<Suspense fallback={<PageFallback />}><SavedSection /></Suspense>} />
                    <Route path={`${Routes.profile.root}/*`} element={<Suspense fallback={<PageFallback />}><ProfileSection /></Suspense>} />
                    <Route path={`${Routes.groups.root}/*`} element={<Suspense fallback={<PageFallback />}><GroupsSection /></Suspense>} />
                    <Route path="/trip/*" element={<Suspense fallback={<PageFallback />}><TripSection /></Suspense>} />
                </Route>

                {/* Join links work signed out too: they show the invite, then sign-up / sign-in bring the person back. */}
                <Route path={Routes.join(":token")} element={<JoinShell />}>
                    <Route index element={<Suspense fallback={<PageFallback />}><JoinPage /></Suspense>} />
                </Route>

                {/* Landing page for everyone; signed-in users get an "Open the map" link instead of sign-in. */}
                <Route
                    path={Routes.root}
                    element={<LandingPage />}
                />
                <Route path="*" element={<Navigate to={Routes.explore} replace />} />
            </RouterRoutes>
        </Suspense>
    );
}

/** The app around a join link when signed in, the auth frame when not. */
function JoinShell() {
    const isLoggedIn = useAuthStore((s) => s.isLoggedIn);
    return isLoggedIn ? <AppShell /> : <AuthLayout />;
}
