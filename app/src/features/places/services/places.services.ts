import axiosInstance, { toApiError } from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type {
    AutocompleteSuggestion,
    IdentifyResult,
    LatLng,
    NearbyQuery,
    NearbyResponse,
    PlaceAddress,
    PlaceDetails,
    ResolvedPlace,
    SearchResult,
    SummaryLength,
    SummaryResult,
} from "../interfaces/places.interfaces";

export const getNearbyPlaces = async (query: NearbyQuery): Promise<NearbyResponse> => {
    try {
        const response = await axiosInstance.get(ApiRoutes.places.nearby, {
            params: { ...query, categories: query.categories.join(","), lat: query.lat.toFixed(5), lng: query.lng.toFixed(5) },
        });
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't load places.");
    }
};

export const getPlaceDetails = async (id: string, lang: string, from?: LatLng | null): Promise<PlaceDetails> => {
    try {
        const response = await axiosInstance.get(ApiRoutes.places.detail(id), { params: { lang, ...(from ? { lat: from.lat.toFixed(4), lng: from.lng.toFixed(4) } : {}) } });
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't load this place.");
    }
};

export const getPlaceSummary = async (id: string, lang: string, length: SummaryLength): Promise<SummaryResult> => {
    try {
        const response = await axiosInstance.get(ApiRoutes.places.summary(id), { params: { lang, length } });
        return response.data;
    } catch (error) {
        throw toApiError(error, "Summary isn't available right now.");
    }
};

export const searchPlaces = async (q: string, lang: string, near?: LatLng | null): Promise<SearchResult[]> => {
    try {
        const response = await axiosInstance.get(ApiRoutes.places.search, { params: { q, lang, ...(near ? { lat: near.lat.toFixed(3), lng: near.lng.toFixed(3) } : {}) } });
        return response.data.data;
    } catch (error) {
        throw toApiError(error, "Search failed. Please try again.");
    }
};

export const autocompletePlaces = async (input: string, lang: string, sessionToken: string, near?: LatLng | null): Promise<AutocompleteSuggestion[]> => {
    try {
        const response = await axiosInstance.get(ApiRoutes.places.autocomplete, {
            params: { input, lang, session_token: sessionToken, ...(near ? { lat: near.lat.toFixed(3), lng: near.lng.toFixed(3) } : {}) },
        });
        return response.data.data;
    } catch (error) {
        throw toApiError(error, "Suggestions are unavailable.");
    }
};

export const resolvePlace = async (google_place_id: string, lang: string): Promise<ResolvedPlace> => {
    try {
        const response = await axiosInstance.post(ApiRoutes.places.resolve, { google_place_id, lang });
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't open that place.");
    }
};

export const lookupPlaceAddress = async (google_place_id: string, lang: string, local = false): Promise<PlaceAddress> => {
    try {
        const response = await axiosInstance.post(ApiRoutes.places.address, { google_place_id, lang, local });
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't get that place's address.");
    }
};

export interface IdentifyInput {
    photo: Blob;
    lat: number;
    lng: number;
    heading?: number | null;
    accuracy?: number | null;
    lang: string;
}

export const identifyPlace = async (input: IdentifyInput, signal?: AbortSignal): Promise<IdentifyResult> => {
    try {
        const form = new FormData();
        form.append("photo", input.photo, "photo.jpg");
        form.append("lat", input.lat.toFixed(6));
        form.append("lng", input.lng.toFixed(6));
        form.append("lang", input.lang);
        if (input.heading != null) form.append("heading", String(Math.round(input.heading)));
        if (input.accuracy != null) form.append("accuracy", String(Math.round(input.accuracy)));
        const response = await axiosInstance.post(ApiRoutes.places.identify, form, { headers: { "Content-Type": "multipart/form-data" }, signal, timeout: 30000 });
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't identify the photo.");
    }
};
