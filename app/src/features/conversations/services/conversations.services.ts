import axiosInstance, { toApiError } from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import { streamSse } from "@/lib/sse";
import type { Conversation, ConversationListItem, ConversationMessage, Paged, QaEvent } from "../interfaces/conversations.interfaces";

export const getConversations = async (params: { cursor?: string; q?: string }): Promise<Paged<ConversationListItem>> => {
    try {
        const response = await axiosInstance.get(ApiRoutes.conversations.prefix, { params });
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't load your conversations.");
    }
};

export const getPlaceConversations = async (placeId: string): Promise<Paged<ConversationListItem>> => {
    try {
        const response = await axiosInstance.get(ApiRoutes.places.conversations(placeId));
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't load conversations.");
    }
};

export const getConversation = async (id: string): Promise<Conversation> => {
    try {
        const response = await axiosInstance.get(ApiRoutes.conversations.detail(id));
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't open the conversation.");
    }
};

export const getConversationMessages = async (id: string, cursor?: string): Promise<Paged<ConversationMessage>> => {
    try {
        const response = await axiosInstance.get(ApiRoutes.conversations.messages(id), { params: { cursor, limit: 50 } });
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't load messages.");
    }
};

export const getSuggestedQuestions = async (placeId: string, lang: string): Promise<string[]> => {
    try {
        const response = await axiosInstance.get(ApiRoutes.places.suggested_questions(placeId), { params: { lang } });
        return response.data.data;
    } catch (error) {
        throw toApiError(error, "Couldn't load suggestions.");
    }
};

export const deleteConversation = async (id: string): Promise<void> => {
    try {
        await axiosInstance.delete(ApiRoutes.conversations.detail(id));
    } catch (error) {
        throw toApiError(error, "Couldn't delete the conversation.");
    }
};

export const deleteAllConversations = async (): Promise<{ count: number }> => {
    try {
        const response = await axiosInstance.delete(ApiRoutes.conversations.prefix);
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't delete your conversations.");
    }
};

type OnQaEvent = (event: QaEvent) => void;

/** Starts a conversation about a place with a first question; streams the answer. */
export const startConversationStream = (placeId: string, content: string, lang: string, onEvent: OnQaEvent, signal: AbortSignal) =>
    streamSse(ApiRoutes.places.conversations(placeId), { method: "POST", body: { content, lang }, signal, onEvent: onEvent as never });

export const askQuestionStream = (conversationId: string, content: string, lang: string, onEvent: OnQaEvent, signal: AbortSignal) =>
    streamSse(ApiRoutes.conversations.messages(conversationId), { method: "POST", body: { content, lang }, signal, onEvent: onEvent as never });

export const retryAnswerStream = (conversationId: string, messageId: string, lang: string, onEvent: OnQaEvent, signal: AbortSignal) =>
    streamSse(ApiRoutes.conversations.retry(conversationId, messageId), { method: "POST", body: { lang }, signal, onEvent: onEvent as never });
