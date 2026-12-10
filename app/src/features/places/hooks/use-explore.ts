import { useEffect, useMemo } from "react";
import { useNearbyPlaces } from "./use-places";
import { INDOOR_CATEGORIES, type LatLng, type NearbyQuery, type PoiListItem } from "../interfaces/places.interfaces";
import { useExploreStore, SavedFilters } from "@/stores/explore";
import { useActiveLocation } from "@/stores/location";
import { usePreferences } from "@/features/users/hooks/use-users";
import { useSavedPlaces } from "@/features/lists/hooks/use-lists";
import { useWeather } from "@/features/weather/hooks/use-weather";
import { distanceMeters } from "@/lib/geo";

/** Movement before nearby results refresh (§3.2): 150 m walking, 1 km driving. */
export const refreshThreshold = (mode: string) => (mode === "DRIVE" ? 1000 : mode === "BICYCLE" ? 400 : 150);

/** Effective Explore filters: the user's choices, falling back to their preferences. */
export const useExploreFilters = () => {
    const prefs = usePreferences();
    const selectedCategories = useExploreStore((s) => s.categories);
    // Nothing selected = no explicit filter: fall back to the categories from preferences.
    const categories = selectedCategories.length ? selectedCategories : prefs.default_categories;
    const radius = useExploreStore((s) => s.radius) ?? prefs.default_radius_m;
    const sort = useExploreStore((s) => s.sort);
    const indoorOnly = useExploreStore((s) => s.indoorOnly);
    const savedFilter = useExploreStore((s) => s.savedFilter);
    const isDefault = useExploreStore((s) => s.categories.length === 0 && s.radius == null && s.sort === "recommended" && !s.indoorOnly && s.savedFilter === SavedFilters.ALL);
    return { categories, selectedCategories, radius, sort, indoorOnly, savedFilter, isDefault, prefs };
};

/**
 * Nearby results for Explore. The fetch point only moves when the user has travelled past the
 * threshold (or picked a new virtual location / "Search this area"), so GPS ticks don't refetch.
 */
export const useExplore = () => {
    const { categories, selectedCategories, radius, sort, indoorOnly, savedFilter, prefs } = useExploreFilters();
    const active = useActiveLocation();
    const fetchCenter = useExploreStore((s) => s.fetchCenter);
    const areaCenter = useExploreStore((s) => s.areaCenter);
    const setFetchCenter = useExploreStore((s) => s.setFetchCenter);

    useEffect(() => {
        if (areaCenter || !active) return;
        const threshold = active.source === "virtual" ? 5 : refreshThreshold(prefs.default_travel_mode);
        if (!fetchCenter || distanceMeters(fetchCenter, active) > threshold) setFetchCenter({ lat: active.lat, lng: active.lng });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [active?.lat, active?.lng, active?.source, areaCenter, prefs.default_travel_mode]);

    const center: LatLng | null = areaCenter ?? fetchCenter;
    const weather = useWeather(center);
    const alerts = weather.data?.alerts ?? [];

    const effectiveCategories = useMemo(() => {
        if (!indoorOnly) return categories;
        const indoor = categories.filter((c) => INDOOR_CATEGORIES.includes(c));
        return indoor.length ? indoor : INDOOR_CATEGORIES;
    }, [categories, indoorOnly]);

    const query: NearbyQuery | null = center
        ? { lat: center.lat, lng: center.lng, radius, categories: effectiveCategories, sort, lang: prefs.language, boost_indoor: alerts.length > 0 || undefined }
        : null;
    const nearby = useNearbyPlaces(query);
    const { data: saved } = useSavedPlaces();

    const savedById = useMemo(() => new Map((saved ?? []).map((p) => [p.place_id, p])), [saved]);

    const items: PoiListItem[] = useMemo(() => {
        const all = nearby.data?.data ?? [];
        let list = indoorOnly ? all.filter((p) => p.indoor || INDOOR_CATEGORIES.includes(p.category)) : all;
        if (savedFilter === SavedFilters.HIDE) list = list.filter((p) => !savedById.has(p.id));
        else if (savedFilter !== SavedFilters.ALL) list = list.filter((p) => savedById.get(p.id)?.list_ids.includes(savedFilter));
        return list;
    }, [nearby.data, indoorOnly, savedFilter, savedById]);

    return { center, query, nearby, items, savedById, weather, alerts, radius, sort, categories, selectedCategories, indoorOnly, prefs, active };
};
