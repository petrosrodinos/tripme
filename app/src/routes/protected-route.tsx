import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuthStore } from "@/stores/auth";
import { RoleTypes, type RoleType } from "@/features/user/interfaces/user.interface";
import { Routes, returnPathFrom } from "./routes";

interface ProtectedRouteProps {
    children: ReactNode;
    /** true: signed-in users only; false: signed-out users only (auth pages). */
    loggedIn: boolean;
    requiredRoles?: RoleType[];
}

export default function ProtectedRoute({ children, loggedIn, requiredRoles }: ProtectedRouteProps) {
    const isLoggedIn = useAuthStore((s) => s.isLoggedIn);
    const role = useAuthStore((s) => s.user?.role ?? RoleTypes.USER);
    const location = useLocation();

    if (loggedIn && !isLoggedIn) return <Navigate to={Routes.auth.sign_in} replace state={{ from: location.pathname + location.search }} />;
    // Just signed in / up on an auth page: continue to where they were headed (e.g. a join link).
    if (!loggedIn && isLoggedIn) return <Navigate to={returnPathFrom(location.state)} replace />;
    // UI hint only: the API enforces roles on every admin endpoint.
    if (requiredRoles && !requiredRoles.includes(role)) return <Navigate to={Routes.explore} replace />;
    return <>{children}</>;
}
