import { useCallback, useEffect, useRef, useState, type FC } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, Building2, Copy, Globe, Loader2, MoreHorizontal, Mic, Plus, RefreshCw, SendHorizontal, Sparkles, Square, Trash2, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useConversationMessages, useDeleteConversation, useQaStream, useSuggestedQuestions } from "@/features/conversations/hooks/use-conversations";
import { MAX_MESSAGES_PER_CONVERSATION, QUESTION_MAX_LENGTH, type Citation, type Conversation, type ConversationMessage } from "@/features/conversations/interfaces/conversations.interfaces";
import type { PlaceDetails } from "@/features/places/interfaces/places.interfaces";
import { useOnline } from "@/hooks/use-online";
import { useDictation } from "@/hooks/use-dictation";
import { useSpeech } from "@/hooks/use-speech";
import { toast } from "@/hooks/use-toast";
import { CONVERSATION_PARAM } from "@/routes/routes";
import { cn } from "@/lib/utils";

export const NEW_CONVERSATION = "new";

interface ConversationViewProps {
    place: PlaceDetails;
    lang: string;
    conversationId: string;
    initialQuestion: string | null;
    onInitialQuestionUsed: () => void;
    onBack: () => void;
}

const STATUS_TEXT = (s: { status: string; query?: string; count?: number }) =>
    s.status === "searching" ? (s.query ? `Searching the web for “${s.query}”…` : "Searching the web…") : s.status === "reading" ? `Reading ${s.count ?? "the"} source${s.count === 1 ? "" : "s"}…` : s.status === "writing" ? "Writing…" : "Thinking…";

/** Place Q&A (§3.5): streamed, sourced answers; stop, retry, copy, listen; stored per place. */
export const ConversationView: FC<ConversationViewProps> = ({ place, lang, conversationId, initialQuestion, onInitialQuestionUsed, onBack }) => {
    const [, setSearchParams] = useSearchParams();
    const online = useOnline();
    const speech = useSpeech();
    const isNew = conversationId === NEW_CONVERSATION;
    const messages = useConversationMessages(isNew ? null : conversationId);
    const del = useDeleteConversation();
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [draft, setDraft] = useState("");
    const scrollRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLTextAreaElement>(null);
    const [interim, setInterim] = useState("");
    const dictation = useDictation({
        lang,
        onText: (t) => setDraft((d) => `${d}${d && !/\s$/.test(d) ? " " : ""}${t.trim()}`.slice(0, QUESTION_MAX_LENGTH)),
        onInterim: setInterim,
        onError: (e) => toast({ title: e === "not-allowed" || e === "service-not-allowed" ? "Microphone access is blocked" : "Couldn't hear you, try again", variant: "destructive" }),
    });

    const onConversation = useCallback(
        (c: Conversation) => {
            if (conversationId === NEW_CONVERSATION) {
                const next = new URLSearchParams(window.location.search);
                next.set(CONVERSATION_PARAM, c.id);
                setSearchParams(next, { replace: true });
            }
        },
        [conversationId, setSearchParams],
    );
    const qa = useQaStream(place.id, lang, onConversation);
    const list = messages.data?.data ?? [];
    // While streaming, the server copy of the answer (status STREAMING) is replaced by the live draft.
    const settled = qa.streaming ? list.filter((m) => m.status !== "STREAMING" && m.id !== qa.draft?.id) : list;
    const shown: ConversationMessage[] = [...settled, ...(qa.pendingQuestion ? [qa.pendingQuestion] : []), ...(qa.draft ? [qa.draft] : [])];
    const suggestions = useSuggestedQuestions(place.id, lang, online && !list.length);
    const atLimit = list.length >= MAX_MESSAGES_PER_CONVERSATION;
    const canAsk = online && !qa.streaming && !atLimit;

    const ask = (text: string) => {
        const content = text.trim().slice(0, QUESTION_MAX_LENGTH);
        if (!content || !canAsk) return;
        dictation.stop();
        setDraft("");
        void qa.ask(isNew ? null : conversationId, content);
    };

    // A question typed in the summary card starts the conversation.
    const askedRef = useRef<string | null>(null);
    useEffect(() => {
        if (initialQuestion && online && askedRef.current !== initialQuestion) {
            askedRef.current = initialQuestion;
            onInitialQuestionUsed();
            void qa.ask(isNew ? null : conversationId, initialQuestion);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [initialQuestion]);

    // Keep the newest message in view while streaming.
    useEffect(() => {
        const el = scrollRef.current;
        if (el) el.scrollTo({ top: el.scrollHeight, behavior: qa.streaming ? "auto" : "smooth" });
    }, [shown.length, qa.draft?.content, qa.status, qa.streaming]);

    const lastAssistant = [...shown].reverse().find((m) => m.role === "ASSISTANT");

    return (
        <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex flex-none items-center gap-1 border-b border-hairline px-2 pb-2 pt-1 md:px-4 md:pt-4">
                <Button variant="ghost" size="sm" onClick={onBack} className="min-w-0 gap-1.5">
                    <ArrowLeft className="size-[18px]" /> <span className="truncate">{place.name}</span>
                </Button>
                <span className="flex-1" />
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label="Conversation options">
                            <MoreHorizontal />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuItem
                            disabled={isNew && !list.length}
                            onSelect={() => {
                                qa.reset();
                                const next = new URLSearchParams(window.location.search);
                                next.set(CONVERSATION_PARAM, NEW_CONVERSATION);
                                setSearchParams(next, { replace: true });
                            }}
                        >
                            <Plus /> New conversation
                        </DropdownMenuItem>
                        {!isNew && (
                            <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem className="text-error focus:text-error" onSelect={() => setConfirmDelete(true)}>
                                    <Trash2 /> Delete conversation
                                </DropdownMenuItem>
                            </>
                        )}
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>

            <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 md:px-6" aria-live="polite">
                {messages.isLoading && !isNew ? (
                    <div className="flex flex-col gap-4">
                        <Skeleton className="ml-auto h-10 w-2/3 rounded-2xl" />
                        <Skeleton className="h-24 w-5/6 rounded-2xl" />
                    </div>
                ) : messages.error && !list.length ? (
                    <div className="flex flex-col items-center gap-3 py-10 text-center text-muted-text">
                        <AlertTriangle className="size-6" />
                        {messages.error.message}
                    </div>
                ) : !shown.length ? (
                    <div className="flex flex-col items-center px-2 pt-6 text-center">
                        <span className="grid size-14 place-items-center rounded-full bg-primary-soft text-primary">
                            <Sparkles className="size-6" />
                        </span>
                        <h2 className="title-md mt-3">Ask about {place.name}</h2>
                        <p className="mt-1.5 text-[15px] text-muted-text">Short answers from the place's sources and the web, with links.</p>
                        <div className="mt-5 flex w-full flex-col gap-2">
                            {suggestions.isLoading
                                ? Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-11 w-full rounded-full" />)
                                : suggestions.data?.slice(0, 4).map((s) => (
                                      <button
                                          key={s}
                                          type="button"
                                          disabled={!canAsk}
                                          onClick={() => ask(s)}
                                          className="min-h-11 rounded-full border border-hairline px-4 py-2 text-left text-[15px] text-ink hover:bg-surface-soft disabled:opacity-50"
                                      >
                                          {s}
                                      </button>
                                  ))}
                        </div>
                    </div>
                ) : (
                    <div className="flex flex-col gap-4">
                        {shown.map((m) =>
                            m.role === "USER" ? (
                                <div key={m.id} className="ml-auto max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-primary-soft px-3.5 py-2.5 text-[15px] text-ink">
                                    {m.content}
                                </div>
                            ) : (
                                <AnswerBubble
                                    key={m.id}
                                    message={m}
                                    streaming={qa.draft?.id === m.id}
                                    status={qa.draft?.id === m.id ? qa.status : null}
                                    speaking={speech.speakingId === m.id}
                                    canRetry={online && !qa.streaming && !isNew}
                                    onListen={() => speech.toggle(m.id, m.content, lang)}
                                    onRetry={() => void qa.retry(conversationId, m.id)}
                                    speechSupported={speech.supported}
                                />
                            ),
                        )}
                        {qa.streaming && !qa.draft && qa.status && (
                            <div className="flex items-center gap-2 text-sm text-muted-text">
                                {qa.status.status === "searching" ? <Globe className="size-4 animate-pulse text-info" /> : <Loader2 className="size-4 animate-spin" />}
                                {STATUS_TEXT(qa.status)}
                            </div>
                        )}
                        {qa.error && (
                            <div className="flex items-start gap-2 rounded-md bg-error/10 px-3 py-2.5 text-sm text-error">
                                <AlertTriangle className="mt-0.5 size-4 flex-none" /> {qa.error}
                            </div>
                        )}
                        {!qa.streaming && qa.suggestions.length > 0 && lastAssistant && (
                            <div className="flex flex-wrap gap-2">
                                {qa.suggestions.slice(0, 3).map((s) => (
                                    <button key={s} type="button" disabled={!canAsk} onClick={() => ask(s)} className="min-h-9 rounded-full border border-hairline px-3.5 py-1.5 text-left text-sm text-ink hover:bg-surface-soft">
                                        {s}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>

            <div className="flex-none border-t border-hairline bg-canvas px-3 pb-[calc(12px+env(safe-area-inset-bottom))] pt-2.5 md:px-5 md:pb-4">
                {atLimit ? (
                    <div className="flex items-center justify-between gap-2 text-sm text-muted-text">
                        This conversation is full.
                        <Button
                            size="sm"
                            onClick={() => {
                                const next = new URLSearchParams(window.location.search);
                                next.set(CONVERSATION_PARAM, NEW_CONVERSATION);
                                setSearchParams(next, { replace: true });
                            }}
                        >
                            New conversation
                        </Button>
                    </div>
                ) : (
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            ask(draft);
                        }}
                        className="flex items-end gap-2"
                    >
                        <div className="min-w-0 flex-1">
                            <textarea
                                ref={inputRef}
                                rows={1}
                                value={dictation.listening && interim ? `${draft}${draft && !/\s$/.test(draft) ? " " : ""}${interim}` : draft}
                                disabled={!online}
                                onChange={(e) => setDraft(e.target.value.slice(0, QUESTION_MAX_LENGTH))}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter" && !e.shiftKey) {
                                        e.preventDefault();
                                        ask(draft);
                                    }
                                }}
                                placeholder={online ? "Ask a question…" : "You're offline — reconnect to ask"}
                                aria-label="Your question"
                                className="block max-h-32 min-h-11 w-full resize-none rounded-[20px] border border-hairline bg-canvas px-4 py-2.5 text-base leading-snug text-ink outline-none [field-sizing:content] placeholder:text-muted-text focus:border-primary disabled:opacity-60"
                            />
                            {draft.length > QUESTION_MAX_LENGTH - 80 && (
                                <div className="mt-1 text-right caption text-muted-text tabular-nums">
                                    {draft.length}/{QUESTION_MAX_LENGTH}
                                </div>
                            )}
                        </div>
                        {dictation.supported && !qa.streaming && (
                            <Button
                                type="button"
                                size="icon"
                                variant={dictation.listening ? "default" : "secondary"}
                                disabled={!online}
                                onClick={dictation.toggle}
                                aria-pressed={dictation.listening}
                                aria-label={dictation.listening ? "Stop dictating" : "Dictate your question"}
                                className={cn(dictation.listening && "animate-pulse")}
                            >
                                <Mic />
                            </Button>
                        )}
                        {qa.streaming ? (
                            <Button type="button" size="icon" variant="secondary" onClick={qa.stop} aria-label="Stop answer">
                                <Square className="size-4 fill-current" />
                            </Button>
                        ) : (
                            <Button type="submit" size="icon" disabled={!draft.trim() || !canAsk} aria-label="Send question">
                                <SendHorizontal />
                            </Button>
                        )}
                    </form>
                )}
                <p className="mt-1.5 text-center text-[11px] text-muted-text">AI-generated · may contain mistakes</p>
            </div>

            <ConfirmationDialog
                isOpen={confirmDelete}
                onClose={() => setConfirmDelete(false)}
                onConfirm={() =>
                    del.mutate(conversationId, {
                        onSuccess: () => {
                            setConfirmDelete(false);
                            onBack();
                        },
                    })
                }
                title="Delete this conversation?"
                description="All its questions and answers are removed on every device."
                confirmText="Delete"
                variant="destructive"
                isLoading={del.isPending}
            />
        </div>
    );
};

interface AnswerBubbleProps {
    message: ConversationMessage;
    streaming: boolean;
    status: { status: string; query?: string; count?: number } | null;
    speaking: boolean;
    speechSupported: boolean;
    canRetry: boolean;
    onListen: () => void;
    onRetry: () => void;
}

const AnswerBubble: FC<AnswerBubbleProps> = ({ message: m, streaming, status, speaking, speechSupported, canRetry, onListen, onRetry }) => {
    const failed = m.status === "FAILED";
    return (
        <div className="max-w-full">
            {streaming && status && status.status !== "writing" && (
                <div className="mb-1.5 flex items-center gap-2 text-sm text-muted-text">
                    {status.status === "searching" ? <Globe className="size-4 animate-pulse text-info" /> : <Loader2 className="size-4 animate-spin" />}
                    {STATUS_TEXT(status)}
                </div>
            )}
            {failed ? (
                <div className="flex items-center justify-between gap-3 rounded-2xl rounded-bl-md bg-surface-card px-3.5 py-3 text-[15px] text-muted-text">
                    <span className="flex items-center gap-2">
                        <AlertTriangle className="size-4 text-error" /> The answer failed.
                    </span>
                    {canRetry && (
                        <Button size="sm" variant="secondary" onClick={onRetry}>
                            <RefreshCw /> Retry
                        </Button>
                    )}
                </div>
            ) : (
                <div className="whitespace-pre-wrap font-serif text-[17px] leading-[1.55] text-ink">
                    {m.content}
                    {streaming && <span className="ml-0.5 inline-block h-[1em] w-0.5 translate-y-[3px] bg-primary [animation:tm-blink_1s_steps(1)_infinite]" />}
                </div>
            )}
            {m.status === "STOPPED" && <div className="mt-1 caption text-muted-text">Stopped</div>}
            {m.web_search_unavailable && !streaming && <div className="mt-1.5 caption text-warning">Web search unavailable — answer based on saved sources</div>}
            {!streaming && m.citations.length > 0 && <CitationChips citations={m.citations} />}
            {!streaming && !failed && m.content && (
                <div className="mt-1 flex items-center gap-0.5 text-muted-text">
                    {speechSupported && (
                        <button type="button" onClick={onListen} aria-label={speaking ? "Stop reading" : "Listen to answer"} className={cn("grid size-9 place-items-center rounded-full hover:bg-surface-card", speaking && "text-primary")}>
                            {speaking ? <Square className="size-3.5 fill-current" /> : <Volume2 className="size-[18px]" />}
                        </button>
                    )}
                    <button
                        type="button"
                        aria-label="Copy answer"
                        className="grid size-9 place-items-center rounded-full hover:bg-surface-card"
                        onClick={() =>
                            navigator.clipboard
                                .writeText(m.content)
                                .then(() => toast({ title: "Answer copied", duration: 1500 }))
                                .catch(() => toast({ title: "Couldn't copy", variant: "error" }))
                        }
                    >
                        <Copy className="size-4" />
                    </button>
                    {m.status === "STOPPED" && canRetry && (
                        <button type="button" onClick={onRetry} className="ml-1 rounded-full px-2.5 py-1.5 text-sm font-medium text-primary hover:bg-primary-soft">
                            Retry
                        </button>
                    )}
                </div>
            )}
        </div>
    );
};

const CitationChips: FC<{ citations: Citation[] }> = ({ citations }) => (
    <div className="mt-2 flex flex-wrap gap-1.5">
        {citations.map((c) =>
            // The agency's trip notes have no link: a plain chip.
            c.source === "AGENCY" || !c.url ? (
                <span key={`${c.source}-${c.title}`} title={c.title} className="inline-flex h-8 max-w-full items-center gap-1.5 rounded-full border border-hairline bg-primary-soft px-3 text-[13px] text-ink">
                    <Building2 className="size-3.5 flex-none text-primary" />
                    <span className="truncate">{c.title}</span>
                </span>
            ) : (
            <a
                key={c.url}
                href={c.url}
                target="_blank"
                rel="noreferrer"
                title={c.title}
                className="inline-flex h-8 max-w-full items-center gap-1.5 rounded-full border border-hairline bg-surface-soft px-3 text-[13px] text-ink hover:bg-surface-card"
            >
                {c.source === "WEB" ? <Globe className="size-3.5 flex-none text-muted-text" /> : <span className="flex-none text-[11px] font-semibold text-muted-text">{c.source === "WIKIPEDIA" ? "W" : c.source === "GOOGLE" ? "G" : "WD"}</span>}
                <span className="truncate">{c.source === "WEB" ? c.title : c.title.replace(/^Wikipedia: /, "")}</span>
                {c.domain && c.domain !== c.title && <span className="flex-none text-muted-text">{c.domain}</span>}
            </a>
            ),
        )}
    </div>
);
