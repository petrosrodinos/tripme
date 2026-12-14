import { Navigate, useLocation, useParams } from "react-router-dom";
import { Routes } from "@/routes/routes";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Old console addresses, still in emails and notifications sent before /console:
 * /agency → /console, /agency/trips/:id → /console/trips/:id (the trip switches to its agency),
 * /agency/:agencyId/<section> → /console/<section>?agency=<agencyId>.
 */
export default function LegacyAgencyRedirect() {
    const { "*": rest = "" } = useParams();
    const { search } = useLocation();
    const [first, ...tail] = rest.split("/").filter(Boolean);
    if (!first || !UUID.test(first)) return <Navigate to={`${Routes.console.root}${rest ? `/${rest}` : ""}${search}`} replace />;
    const params = new URLSearchParams(search);
    params.set("agency", first);
    return <Navigate to={`${Routes.console.root}${tail.length ? `/${tail.join("/")}` : ""}?${params}`} replace />;
}
