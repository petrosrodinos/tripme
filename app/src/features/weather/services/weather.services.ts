import axiosInstance, { toApiError } from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type { WeatherForecast } from "../interfaces/weather.interfaces";

/** Coordinates are rounded to ≈ 1 km before they leave the device (privacy page). */
export const getWeather = async (lat: number, lng: number): Promise<WeatherForecast> => {
    try {
        const response = await axiosInstance.get(ApiRoutes.weather.prefix, { params: { lat: lat.toFixed(2), lng: lng.toFixed(2) } });
        return response.data;
    } catch (error) {
        throw toApiError(error, "Weather is unavailable right now.");
    }
};
