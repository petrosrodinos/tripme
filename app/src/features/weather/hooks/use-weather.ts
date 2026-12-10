import { useQuery } from "@tanstack/react-query";
import { getWeather } from "../services/weather.services";
import type { LatLng } from "@/features/places/interfaces/places.interfaces";

/** Forecast for the ≈ 10 km area around a point (server caches 30 min per area). */
export const useWeather = (point: LatLng | null) => {
    const lat = point ? Number(point.lat.toFixed(1)) : null;
    const lng = point ? Number(point.lng.toFixed(1)) : null;
    return useQuery({
        queryKey: ["weather", lat, lng],
        queryFn: () => getWeather(point!.lat, point!.lng),
        enabled: !!point,
        staleTime: 30 * 60_000,
        gcTime: 6 * 3600_000,
        refetchInterval: 30 * 60_000,
    });
};
