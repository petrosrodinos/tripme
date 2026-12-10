import { RouteKinds, type RouteKind } from "@/features/routes/interfaces/routes.interfaces";

export const RouteKindOptions: { id: RouteKind; label: string }[] = [
    { id: RouteKinds.ROUTE, label: "Route" },
    { id: RouteKinds.DAY_PLAN, label: "Day plan" },
];

export const getRouteKindLabel = (id: RouteKind | string) => RouteKindOptions.find((o) => o.id === id)?.label ?? "Route";

/** Label of the "My location" endpoint (also stored as the waypoint label of saved routes). */
export const CURRENT_LOCATION_LABEL = "My location";

/** Alternative route cards: the first is the fastest. */
export const getRouteAlternativeLabel = (index: number) => (index === 0 ? "Fastest" : `Alternative ${index}`);
