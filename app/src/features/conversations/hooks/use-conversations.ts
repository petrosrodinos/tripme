import { useCallback, useEffect, useRef, useState } from "react";
import { onlineManager, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
    askQuestionStream,
    deleteAllConversations,
    deleteConversation,
    getConversationMessages,
    getConversations,
    getPlaceConversations,
    getSuggestedQuestions,
    retryAnswerStream,
    startConversationStream,
} from "../services/conversations.services";
import type { Conversation, ConversationListItem, ConversationMessage, Paged, QaEvent, QaStatus } from "../interfaces/conversations.interfaces";
import { offlineConversations, offlinePlace, removeOfflineConversations } from "@/lib/offline-store";
import { placeKey } from "@/features/places/hooks/use-places";
import { toast } from "@/hooks/use-toast";

export const CONVERSATIONS_KEY = ["conversations"] as const;
export const messagesKey = (id: string) => ["conversations", id, "messages"] as const;
export const placeConversationsKey = (placeId: string) => ["conversations", "place", placeId] as const;

/** Conversations saved in offline packs, shaped like the online list (place name search on the device). */
const offlineConversationItems = async (offline: Awaited<ReturnType<typeof offlineConversations>>, q: string): Promise<ConversationListItem[]> => {
    const needle = q.trim().toLowerCase();
    const items = await Promise.all(
        offline.map(async (c): Promise<ConversationListItem | null> => {
            const place = await offlinePlace(c.place_id);
            if (!place) return null;
            const lastQuestion = [...c.messages].reverse().find((m) => m.role === "USER") ?? null;
            return {
                id: c.id,
                place_uuid: c.place_id,
                title: c.title,
                message_count: c.message_count,
                last_message_at: c.last_message_at,
                created_at: c.messages[0]?.created_at ?? c.last_message_at,
                place: { id: place.id, name: place.name, category: place.category, lat: place.lat, lng: place.lng },
                last_question: lastQuestion?.content ?? null,
                last_question_at: lastQuestion?.created_at ?? null,
            };
        }),
    );
    return items.filter((i): i is ConversationListItem => !!i && (!needle || i.place.name.toLowerCase().includes(needle)));
};

export const useConversations = (q: string) =>
    useInfiniteQuery({
        queryKey: ["conversations", "list", q],
        queryFn: async ({ pageParam }) => {
            if (!onlineManager.isOnline()) {
                const offline = await offlineConversations();
                return { data: await offlineConversationItems(offline, q), meta: { next_cursor: null }, offline } as Paged<ConversationListItem> & { offline: typeof offline };
            }
            return getConversations({ cursor: pageParam, q: q || undefined }) as Promise<Paged<ConversationListItem> & { offline?: undefined }>;
        },
        initialPageParam: undefined as string | undefined,
        getNextPageParam: (last) => last.meta.next_cursor ?? undefined,
    });

export const usePlaceConversations = (placeId: string | null) =>
    useQuery({ queryKey: placeConversationsKey(placeId ?? ""), queryFn: () => getPlaceConversations(placeId!), enabled: !!placeId });

/** The newest page of messages (the API pages backwards in time). */
export const useConversationMessages = (conversationId: string | null) =>
    useQuery({
        queryKey: messagesKey(conversationId ?? ""),
        queryFn: async (): Promise<Paged<ConversationMessage>> => {
            const fromPack = async () => {
                const c = (await offlineConversations()).find((x) => x.id === conversationId);
                return c ? { data: c.messages.map((m) => ({ ...m, conversation_id: c.id, citations: (m.citations as never) ?? [], used_web_search: false, web_search_unavailable: false })) as ConversationMessage[], meta: { next_cursor: null } } : null;
            };
            if (!onlineManager.isOnline()) {
                const offline = await fromPack();
                if (offline) return offline;
            }
            return getConversationMessages(conversationId!);
        },
        enabled: !!conversationId,
    });

export const useSuggestedQuestions = (placeId: string | null, lang: string, enabled = true) =>
    useQuery({ queryKey: ["places", placeId, "suggested-questions", lang], queryFn: () => getSuggestedQuestions(placeId!, lang), enabled: !!placeId && enabled, staleTime: 24 * 3600_000 });

export const useDeleteConversation = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (id: string) => {
            await deleteConversation(id);
            // "Deleting one removes it everywhere", including copies inside offline packs.
            await removeOfflineConversations([id]);
        },
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: CONVERSATIONS_KEY });
            qc.invalidateQueries({ queryKey: ["places"] });
            toast({ title: "Conversation deleted", duration: 2000 });
        },
        onError: (error: Error) => {
            toast({ title: "Could not delete conversation", description: error.message, variant: "error" });
        },
    });
};

export const useDeleteAllConversations = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async () => {
            const result = await deleteAllConversations();
            await removeOfflineConversations();
            return result;
        },
        onSuccess: (r) => {
            qc.invalidateQueries({ queryKey: CONVERSATIONS_KEY });
            qc.invalidateQueries({ queryKey: ["places"] });
            toast({ title: "All conversations deleted", description: `${r.count} conversation${r.count === 1 ? "" : "s"} removed.` });
        },
        onError: (error: Error) => {
            toast({ title: "Could not delete conversations", description: error.message, variant: "error" });
        },
    });
};

export interface QaStreamState {
    streaming: boolean;
    status: QaStatus | null;
    /** The assistant message being written (content grows with each delta). */
    draft: ConversationMessage | null;
    pendingQuestion: ConversationMessage | null;
    suggestions: string[];
    webSearchUnavailable: boolean;
    error: string | null;
}

const initial: QaStreamState = { streaming: false, status: null, draft: null, pendingQuestion: null, suggestions: [], webSearchUnavailable: false, error: null };

/**
 * Asks a question (new or existing conversation), streaming the answer.
 * Stop aborts the request; the server keeps the partial answer as STOPPED.
 */
export const useQaStream = (placeId: string, lang: string, onConversation: (c: Conversation) => void) => {
    const qc = useQueryClient();
    const [state, setState] = useState<QaStreamState>(initial);
    const controllerRef = useRef<AbortController | null>(null);
    const conversationRef = useRef<string | null>(null);

    useEffect(() => () => controllerRef.current?.abort(), []);

    const appendMessage = (conversationId: string, message: ConversationMessage) => {
        qc.setQueryData<Paged<ConversationMessage>>(messagesKey(conversationId), (old) => {
            const data = (old?.data ?? []).filter((m) => m.id !== message.id);
            return { data: [...data, message], meta: old?.meta ?? { next_cursor: null } };
        });
    };

    const run = useCallback(
        async (start: (onEvent: (e: QaEvent) => void, signal: AbortSignal) => Promise<void>, optimisticQuestion?: string) => {
            controllerRef.current?.abort();
            const controller = new AbortController();
            controllerRef.current = controller;
            setState({
                ...initial,
                streaming: true,
                status: { status: "thinking" },
                pendingQuestion: optimisticQuestion
                    ? { id: "pending", conversation_id: "", role: "USER", content: optimisticQuestion, citations: [], status: "COMPLETE", used_web_search: false, web_search_unavailable: false, created_at: new Date().toISOString() }
                    : null,
            });
            let draft: ConversationMessage | null = null;
            const onEvent = (e: QaEvent) => {
                switch (e.event) {
                    case "conversation":
                        conversationRef.current = e.data.id;
                        onConversation(e.data);
                        break;
                    case "user_message":
                        conversationRef.current = e.data.conversation_id;
                        appendMessage(e.data.conversation_id, e.data);
                        setState((s) => ({ ...s, pendingQuestion: null }));
                        break;
                    case "assistant_message":
                        draft = e.data;
                        setState((s) => ({ ...s, draft: e.data }));
                        break;
                    case "status":
                        setState((s) => ({ ...s, status: e.data }));
                        break;
                    case "delta":
                        if (draft) {
                            draft = { ...draft, content: draft.content + e.data.text };
                            const next = draft;
                            setState((s) => ({ ...s, draft: next, status: { status: "writing" } }));
                        }
                        break;
                    case "done":
                        appendMessage(e.data.message.conversation_id, e.data.message);
                        setState((s) => ({ ...s, streaming: false, status: null, draft: null, suggestions: e.data.suggestions, webSearchUnavailable: e.data.web_search_unavailable }));
                        break;
                    case "error":
                        setState((s) => ({ ...s, streaming: false, status: null, error: e.data.message }));
                        break;
                }
            };
            try {
                await start(onEvent, controller.signal);
            } catch (error) {
                setState((s) => ({ ...s, streaming: false, status: null, pendingQuestion: null, error: (error as Error).message }));
            } finally {
                const id = conversationRef.current;
                if (controller.signal.aborted && draft) {
                    // Stopped: show the partial answer at once; the server stores it as STOPPED.
                    const stopped: ConversationMessage = { ...(draft as ConversationMessage), status: "STOPPED" };
                    appendMessage(stopped.conversation_id, stopped);
                    setState((s) => ({ ...s, streaming: false, status: null, draft: null }));
                }
                if (id) {
                    setTimeout(() => qc.invalidateQueries({ queryKey: messagesKey(id) }), controller.signal.aborted ? 1200 : 0);
                }
                qc.invalidateQueries({ queryKey: CONVERSATIONS_KEY });
                qc.invalidateQueries({ queryKey: placeKey(placeId), exact: true });
            }
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [placeId, lang, onConversation, qc],
    );

    const ask = useCallback(
        (conversationId: string | null, content: string) => {
            conversationRef.current = conversationId;
            return run(
                (onEvent, signal) => (conversationId ? askQuestionStream(conversationId, content, lang, onEvent, signal) : startConversationStream(placeId, content, lang, onEvent, signal)),
                content,
            );
        },
        [run, placeId, lang],
    );

    const retry = useCallback(
        (conversationId: string, messageId: string) => {
            conversationRef.current = conversationId;
            qc.setQueryData<Paged<ConversationMessage>>(messagesKey(conversationId), (old) => (old ? { ...old, data: old.data.filter((m) => m.id !== messageId) } : old));
            return run((onEvent, signal) => retryAnswerStream(conversationId, messageId, lang, onEvent, signal));
        },
        [run, lang, qc],
    );

    const stop = useCallback(() => controllerRef.current?.abort(), []);
    const reset = useCallback(() => {
        controllerRef.current?.abort();
        setState(initial);
    }, []);

    return { ...state, ask, retry, stop, reset };
};
