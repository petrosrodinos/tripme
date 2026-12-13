import type { PlaceCategory } from "@/features/places/interfaces/places.interfaces";

export const MessageRoles = { USER: "USER", ASSISTANT: "ASSISTANT" } as const;
export type MessageRole = (typeof MessageRoles)[keyof typeof MessageRoles];

export const MessageStatuses = { COMPLETE: "COMPLETE", STREAMING: "STREAMING", STOPPED: "STOPPED", FAILED: "FAILED" } as const;
export type MessageStatus = (typeof MessageStatuses)[keyof typeof MessageStatuses];

export const QUESTION_MAX_LENGTH = 500;
export const MAX_MESSAGES_PER_CONVERSATION = 100;

export interface Citation {
    title: string;
    url: string;
    domain: string;
    /** AGENCY: the trip notes of the agency running the traveller's trip (no url). */
    source: "WEB" | "WIKIPEDIA" | "GOOGLE" | "WIKIDATA" | "AGENCY";
    retrieved_at: string;
}

export interface ConversationMessage {
    id: string;
    conversation_id: string;
    role: MessageRole;
    content: string;
    citations: Citation[];
    status: MessageStatus;
    used_web_search: boolean;
    web_search_unavailable: boolean;
    created_at: string;
}

export interface ConversationPlace {
    id: string;
    name: string;
    category: PlaceCategory;
    lat: number;
    lng: number;
}

export interface Conversation {
    id: string;
    user_uuid?: string;
    place_uuid: string;
    title: string;
    message_count: number;
    last_message_at: string;
    created_at: string;
    updated_at?: string;
    place?: ConversationPlace | null;
}

export interface ConversationListItem extends Conversation {
    place: ConversationPlace;
    last_question: string | null;
    last_question_at: string | null;
}

export interface Paged<T> {
    data: T[];
    meta: { next_cursor: string | null };
}

export type QaStatus = { status: "thinking" | "searching" | "reading" | "writing"; query?: string; count?: number };

export type QaEvent =
    | { event: "conversation"; data: Conversation }
    | { event: "user_message"; data: ConversationMessage }
    | { event: "assistant_message"; data: ConversationMessage }
    | { event: "status"; data: QaStatus }
    | { event: "delta"; data: { text: string } }
    | { event: "done"; data: { message: ConversationMessage; suggestions: string[]; web_search_unavailable: boolean } }
    | { event: "error"; data: { message: string; code?: string; message_id?: string } };
