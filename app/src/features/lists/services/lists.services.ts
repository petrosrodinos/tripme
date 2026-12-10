import axiosInstance, { toApiError } from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type { CreateListInput, ListItemsPage, ListItemsQuery, PlaceList, PlaceListMembership, SavedPlace } from "../interfaces/lists.interfaces";

export const getLists = async (): Promise<PlaceList[]> => {
    try {
        const response = await axiosInstance.get(ApiRoutes.lists.prefix);
        return response.data.data;
    } catch (error) {
        throw toApiError(error, "Couldn't load your lists.");
    }
};

export const createList = async (data: CreateListInput): Promise<PlaceList> => {
    try {
        const response = await axiosInstance.post(ApiRoutes.lists.prefix, data);
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't create the list.");
    }
};

export const updateList = async (id: string, data: Partial<CreateListInput>): Promise<PlaceList> => {
    try {
        const response = await axiosInstance.patch(ApiRoutes.lists.detail(id), data);
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't rename the list.");
    }
};

export const deleteList = async (id: string): Promise<void> => {
    try {
        await axiosInstance.delete(ApiRoutes.lists.detail(id));
    } catch (error) {
        throw toApiError(error, "Couldn't delete the list.");
    }
};

export const reorderLists = async (ids: string[]): Promise<PlaceList[]> => {
    try {
        const response = await axiosInstance.put(ApiRoutes.lists.order, { ids });
        return response.data.data;
    } catch (error) {
        throw toApiError(error, "Couldn't reorder your lists.");
    }
};

export const getListItems = async (id: string, query: ListItemsQuery): Promise<ListItemsPage> => {
    try {
        const response = await axiosInstance.get(ApiRoutes.lists.items(id), { params: query });
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't load this list.");
    }
};

export const addListItem = async (listId: string, placeId: string): Promise<{ list_id: string; place_id: string; added: boolean }> => {
    try {
        const response = await axiosInstance.post(ApiRoutes.lists.items(listId), { place_id: placeId });
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't save the place.");
    }
};

export const removeListItem = async (listId: string, placeId: string): Promise<void> => {
    try {
        await axiosInstance.delete(ApiRoutes.lists.item(listId, placeId));
    } catch (error) {
        throw toApiError(error, "Couldn't remove the place.");
    }
};

export const reorderListItems = async (listId: string, placeIds: string[]): Promise<void> => {
    try {
        await axiosInstance.put(ApiRoutes.lists.items_order(listId), { place_ids: placeIds });
    } catch (error) {
        throw toApiError(error, "Couldn't save the new order.");
    }
};

export const getPlaceLists = async (placeId: string): Promise<PlaceListMembership[]> => {
    try {
        const response = await axiosInstance.get(ApiRoutes.places.lists(placeId));
        return response.data.data;
    } catch (error) {
        throw toApiError(error, "Couldn't load your lists.");
    }
};

export const getSavedPlaces = async (): Promise<SavedPlace[]> => {
    try {
        const response = await axiosInstance.get(ApiRoutes.me.saved_places);
        return response.data.data;
    } catch (error) {
        throw toApiError(error, "Couldn't load saved places.");
    }
};
