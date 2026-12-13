import { useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { getMapStoreState, type MapMarker } from "@/stores/map";
import { useGroupsStore } from "@/stores/groups";
import { useAuthStore } from "@/stores/auth";
import { useGroups } from "@/features/groups/hooks/use-groups";
import type { PlaceCategory } from "@/features/places/interfaces/places.interfaces";
import { Routes } from "@/routes/routes";
import { useMyTrip, useMyTrips } from "./use-my-trips";
import { localToday } from "../utils/trip-day";

const PARTNERS = "trip-partners";
const TODAY = "trip-itinerary-today";

const PARTNER_CATEGORY: Record<string, PlaceCategory> = { RESTAURANT: "FOOD", TASTING: "FOOD", EXCURSION: "NATURE", BOAT: "NATURE", SHOP: "CULTURE", OTHER: "OTHER" };

/**
 * The traveller's current agency trip on the map (everywhere in the app): the agency's partner places
 * (tap → the trip's extras with "Book / Add to my trip") and today's itinerary stops, numbered.
 * The trip is the active group's, else the one running now.
 */
export const useTripMapLayer = () => {
    const navigate = useNavigate();
    const loggedIn = useAuthStore((s) => s.isLoggedIn);
    const activeGroupId = useGroupsStore((s) => s.activeGroupId);
    const groups = useGroups();
    const trips = useMyTrips(loggedIn);
    const fromGroup = groups.data?.find((g) => g.id === activeGroupId)?.trip?.id;
    const running = trips.data?.find((t) => t.status === "ongoing")?.id;
    const tripId = (fromGroup && trips.data?.some((t) => t.id === fromGroup) ? fromGroup : running) ?? "";
    const trip = useMyTrip(tripId);
    const data = tripId ? trip.data : undefined;

    const partners = useMemo<MapMarker[]>(
        () =>
            (data?.partners ?? []).map((p) => ({
                id: `partner:${p.id}`,
                lat: p.lat,
                lng: p.lng,
                category: PARTNER_CATEGORY[p.category] ?? "OTHER",
                variant: "partner",
                label: `${p.name}${p.price_text ? ` · ${p.price_text}` : ""} — ${data!.branding.app_name ?? data!.branding.name} extra`,
                onClick: () => navigate(`${Routes.trip.detail(data!.id)}?partner=${p.id}`),
            })),
        [data, navigate],
    );

    const today = useMemo<MapMarker[]>(() => {
        if (!data || data.status !== "ongoing") return [];
        const day = localToday();
        return data.itinerary
            .filter((i) => i.day === day && i.lat != null && i.lng != null && i.kind !== "HOTEL")
            .map((i, n) => ({
                id: `itinerary:${i.id}`,
                placeId: i.place_id ?? undefined,
                lat: i.lat!,
                lng: i.lng!,
                category: i.kind === "MEAL" ? "FOOD" : "LANDMARK",
                variant: "numbered",
                number: n + 1,
                label: `${i.start_time ? `${i.start_time} · ` : ""}${i.title}`,
                onClick: () => navigate(Routes.trip.detail(data.id)),
            }));
    }, [data, navigate]);

    useEffect(() => {
        if (partners.length) getMapStoreState().setLayer(PARTNERS, { markers: partners });
        else getMapStoreState().clearLayer(PARTNERS);
    }, [partners]);
    useEffect(() => {
        if (today.length) getMapStoreState().setLayer(TODAY, { markers: today });
        else getMapStoreState().clearLayer(TODAY);
    }, [today]);
    useEffect(
        () => () => {
            getMapStoreState().clearLayer(PARTNERS);
            getMapStoreState().clearLayer(TODAY);
        },
        [],
    );
};
