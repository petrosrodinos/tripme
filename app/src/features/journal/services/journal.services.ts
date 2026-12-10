import axiosInstance, { toApiError } from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import {
    JournalExportFormats,
    type JournalExportFormat,
    type JournalPage,
    type JournalPhoto,
    type JournalQuery,
    type JournalRecap,
    type RecapQuery,
    type UpdateUserPlaceInput,
    type UserPlaceState,
    type VisitedMapPlace,
} from "../interfaces/journal.interfaces";

export const updateUserPlace = async (placeId: string, data: UpdateUserPlaceInput): Promise<UserPlaceState> => {
    try {
        const response = await axiosInstance.patch(ApiRoutes.me.place(placeId), data);
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't save your changes.");
    }
};

export const getPlacePhotos = async (placeId: string): Promise<JournalPhoto[]> => {
    try {
        const response = await axiosInstance.get(ApiRoutes.me.place_photos(placeId));
        return response.data.data;
    } catch (error) {
        throw toApiError(error, "Couldn't load your photos.");
    }
};

export const uploadPlacePhoto = async (placeId: string, photo: Blob, caption?: string): Promise<JournalPhoto> => {
    try {
        const form = new FormData();
        form.append("photo", photo, "photo.jpg");
        if (caption) form.append("caption", caption);
        const response = await axiosInstance.post(ApiRoutes.me.place_photos(placeId), form, { headers: { "Content-Type": "multipart/form-data" }, timeout: 60000 });
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't upload the photo.");
    }
};

export const deletePlacePhoto = async (placeId: string, photoId: string): Promise<void> => {
    try {
        await axiosInstance.delete(ApiRoutes.me.place_photo(placeId, photoId));
    } catch (error) {
        throw toApiError(error, "Couldn't delete the photo.");
    }
};

export const getJournal = async (query: JournalQuery): Promise<JournalPage> => {
    try {
        const response = await axiosInstance.get(ApiRoutes.me.journal, { params: query });
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't load your journal.");
    }
};

export const getVisitedMap = async (): Promise<VisitedMapPlace[]> => {
    try {
        const response = await axiosInstance.get(ApiRoutes.me.journal_map);
        return response.data.data;
    } catch (error) {
        throw toApiError(error, "Couldn't load your visited places.");
    }
};

export const getJournalRecap = async (query: RecapQuery): Promise<JournalRecap> => {
    try {
        const response = await axiosInstance.get(ApiRoutes.me.journal_recap, { params: query });
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't build the recap.");
    }
};

/** Visited places as CSV or GPX. Fetched with the auth header, returned as a Blob to save locally. */
export const downloadJournalExport = async (format: JournalExportFormat): Promise<{ blob: Blob; filename: string }> => {
    try {
        const url = format === JournalExportFormats.GPX ? ApiRoutes.me.journal_gpx : ApiRoutes.me.journal_csv;
        const response = await axiosInstance.get<Blob>(url, { responseType: "blob" });
        const disposition = String(response.headers["content-disposition"] ?? "");
        const match = /filename="?([^";]+)"?/i.exec(disposition);
        const date = new Date().toISOString().slice(0, 10);
        return { blob: response.data, filename: match?.[1]?.replace(/\.(csv|gpx)$/i, `-${date}.$1`) ?? `tripme-visited-${date}.${format}` };
    } catch (error) {
        throw toApiError(error, "Couldn't export your visited places.");
    }
};
