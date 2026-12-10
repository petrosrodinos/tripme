import { useState, type FC } from "react";
import { Loader2, RefreshCw, SendHorizontal, Sparkles, Square, Volume2 } from "lucide-react";
import { Overline } from "@/components/ui/overline";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { usePlaceSummary } from "@/features/places/hooks/use-places";
import type { PlaceDetails } from "@/features/places/interfaces/places.interfaces";
import { useSpeech } from "@/hooks/use-speech";
import { useOnline } from "@/hooks/use-online";
import { cn } from "@/lib/utils";

const SOURCE_LABEL: Record<string, string> = { WIKIPEDIA: "Wikipedia", GOOGLE_PLACES: "Google Maps", GOOGLE: "Google Maps", WIKIDATA: "Wikidata" };

interface SummaryCardProps {
    place: PlaceDetails;
    lang: string;
    onAsk: (question: string) => void;
}

/** "In short" AI summary (§3.4): streamed on first generation, cached after; grounded, sourced, labelled. */
export const SummaryCard: FC<SummaryCardProps> = ({ place, lang, onAsk }) => {
    const [expanded, setExpanded] = useState(false);
    const [question, setQuestion] = useState("");
    const online = useOnline();
    const speech = useSpeech();
    const short = usePlaceSummary(place.id, lang, "SHORT", { offlineFallback: place.summary ?? null });
    const long = usePlaceSummary(place.id, lang, "LONG", { enabled: expanded });
    const result = short.result;

    const head = (right?: React.ReactNode) => (
        <div className="flex min-h-9 items-center justify-between gap-2">
            <Overline>
                <Sparkles /> In short
            </Overline>
            {right}
        </div>
    );

    const askBox = (
        <form
            className="mt-3 flex h-11 items-center gap-1 rounded-md border border-hairline bg-canvas pl-3 pr-1 focus-within:border-primary"
            onSubmit={(e) => {
                e.preventDefault();
                if (question.trim()) {
                    onAsk(question.trim());
                    setQuestion("");
                }
            }}
        >
            <input
                value={question}
                onChange={(e) => setQuestion(e.target.value.slice(0, 500))}
                placeholder={online ? "Ask a question…" : "You're offline — reconnect to ask"}
                disabled={!online}
                aria-label="Ask a question about this place"
                className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-text"
            />
            <button type="submit" disabled={!question.trim() || !online} aria-label="Ask" className="grid size-9 place-items-center rounded-full text-primary disabled:text-muted-soft">
                <SendHorizontal className="size-[18px]" />
            </button>
        </form>
    );

    if (short.phase === "idle" || (short.phase === "loading" && !short.text))
        return (
            <div className="mt-5 rounded-[14px] bg-surface-card px-4 pb-4 pt-3.5" aria-busy="true">
                {head()}
                <div className="mt-2 flex flex-col gap-2">
                    <Skeleton className="h-3 w-[96%]" />
                    <Skeleton className="h-3 w-[88%]" />
                    <Skeleton className="h-3 w-[64%]" />
                </div>
            </div>
        );

    if (short.phase === "generating")
        return (
            <div className="mt-5 rounded-[14px] bg-surface-card px-4 pb-4 pt-3.5" aria-busy="true">
                {head(
                    <span className="flex items-center gap-1.5 pr-2 caption text-muted-text">
                        <Loader2 className="size-3.5 animate-spin" /> Writing summary…
                    </span>,
                )}
                <p className="summary-text mt-0.5" aria-live="polite">
                    {short.text}
                    <span className="ml-0.5 inline-block h-[1.1em] w-0.5 translate-y-[3px] bg-primary [animation:tm-blink_1s_steps(1)_infinite]" />
                </p>
                {!short.text && (
                    <div className="mt-2 flex flex-col gap-2">
                        <Skeleton className="shimmer h-3 w-[96%]" />
                        <Skeleton className="shimmer h-3 w-[88%]" />
                        <Skeleton className="shimmer h-3 w-[64%]" />
                    </div>
                )}
            </div>
        );

    const status = result?.status;
    if (short.phase === "error" || status === "UNAVAILABLE" || status === "FAILED")
        return (
            <div className="mt-5 rounded-[14px] bg-surface-card px-4 pb-4 pt-3.5">
                {head()}
                <p className="mt-1 text-body text-muted-text">{short.error ?? "Summaries are unavailable right now. The place details below are still up to date."}</p>
                {online && (
                    <Button variant="ghost" size="sm" className="-ml-3 mt-1" onClick={short.retry}>
                        <RefreshCw /> Try again
                    </Button>
                )}
                {askBox}
            </div>
        );

    if (status === "NO_SOURCES" || status === "HIDDEN" || !short.text)
        return (
            <div className="mt-5 rounded-[14px] border border-dashed border-hairline px-4 pb-4 pt-3.5">
                {head()}
                <p className="mt-1 text-body text-muted-text">No detailed information available for this place.</p>
                {askBox}
            </div>
        );

    const refs = result?.source_refs?.length
        ? result.source_refs.filter((r) => r.url).map((r) => ({ label: SOURCE_LABEL[r.type] ?? r.title ?? r.type, url: r.url! }))
        : place.source_links.map((l) => ({ label: SOURCE_LABEL[l.type] ?? l.label, url: l.url }));
    const uniqueRefs = refs.filter((r, i) => refs.findIndex((x) => x.label === r.label) === i);
    const speakText = expanded && long.text ? `${short.text} ${long.text}` : short.text;
    const speaking = speech.speakingId === place.id;

    return (
        <div className="mt-5 rounded-[14px] bg-surface-card px-4 pb-4 pt-3.5">
            {head(
                speech.supported && (
                    <button
                        type="button"
                        onClick={() => speech.toggle(place.id, speakText, lang)}
                        aria-label={speaking ? "Stop reading" : "Listen to summary"}
                        aria-pressed={speaking}
                        className={cn("-mr-2 grid size-11 place-items-center rounded-full transition-colors hover:bg-surface-strong", speaking ? "text-primary" : "text-ink")}
                    >
                        {speaking ? <Square className="size-4 fill-current" /> : <Volume2 className="size-5" />}
                    </button>
                ),
            )}
            <p className="summary-text mt-0.5">{short.text}</p>
            {result?.thin_sources && <p className="mt-2 caption text-muted-text">Sources for this place are limited, so the summary is short.</p>}
            {expanded && (
                <>
                    {(long.phase === "loading" || (long.phase === "generating" && !long.text)) && (
                        <div className="mt-3 flex flex-col gap-2">
                            <span className="flex items-center gap-1.5 caption text-muted-text">
                                <Loader2 className="size-3.5 animate-spin" /> Writing more…
                            </span>
                            <Skeleton className="shimmer h-3 w-[94%]" />
                            <Skeleton className="shimmer h-3 w-[80%]" />
                        </div>
                    )}
                    {long.text && long.result?.status !== "NO_SOURCES" && <p className="summary-text mt-3 whitespace-pre-line">{long.text}</p>}
                    {long.phase === "error" && <p className="mt-3 text-sm text-muted-text">{long.error}</p>}
                </>
            )}
            {online || expanded ? (
                <button type="button" onClick={() => setExpanded((e) => !e)} className="mt-2 min-h-8 text-[15px] font-medium text-primary hover:underline">
                    {expanded ? "Show less" : "Read more"}
                </button>
            ) : null}
            <div className="mt-3 border-t border-hairline pt-2.5 text-xs leading-relaxed text-muted-text">
                <span className="inline-flex items-center gap-1">
                    <Sparkles className="size-3" /> AI-generated summary · may contain mistakes
                </span>
                {uniqueRefs.length > 0 && (
                    <div>
                        Sources:{" "}
                        {uniqueRefs.map((r, i) => (
                            <span key={r.url}>
                                {i > 0 && " · "}
                                <a href={r.url} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                                    {r.label}
                                </a>
                            </span>
                        ))}
                    </div>
                )}
                {result?.uses_wikipedia && <div>From Wikipedia, CC BY-SA</div>}
            </div>
            {askBox}
        </div>
    );
};
