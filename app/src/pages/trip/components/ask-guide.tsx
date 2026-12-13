import { useEffect, useRef, useState, type FC } from "react";
import { Send, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { useAskTripGuide, useTripQuestions } from "@/features/my-trips/hooks/use-my-trips";
import type { MyTrip } from "@/features/my-trips/interfaces/my-trips.interfaces";
import { useOnline } from "@/hooks/use-online";

const SUGGESTIONS = ["What time do we leave tomorrow?", "What should I bring today?", "Where is the hotel?", "What's included in the price?"];

/** "Ask your guide": the AI guide answers from the trip's itinerary, announcements and the agency's notes (spec §12.9). */
export const AskGuide: FC<{ trip: MyTrip }> = ({ trip }) => {
    const questions = useTripQuestions(trip.id);
    const ask = useAskTripGuide(trip.id);
    const online = useOnline();
    const [text, setText] = useState("");
    const endRef = useRef<HTMLDivElement>(null);
    const name = trip.branding.app_name ?? trip.branding.name;

    useEffect(() => {
        endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
    }, [questions.data?.length, ask.isPending]);

    const submit = (q: string) => {
        const question = q.trim();
        if (!question || ask.isPending) return;
        ask.mutate(question, { onSuccess: () => setText("") });
    };

    if (!trip.can_ask)
        return <p className="rounded-lg border border-dashed border-hairline p-4 text-[15px] text-muted-text">The AI guide isn't available right now. Call your guide or the agency instead.</p>;

    return (
        <div className="flex flex-col gap-3">
            {questions.isPending ? (
                <Skeleton className="h-24 rounded-lg" />
            ) : !questions.data?.length && !ask.isPending ? (
                <div className="rounded-lg bg-surface-soft p-4">
                    <div className="flex items-center gap-2 font-semibold">
                        <Sparkles className="size-4 text-primary" /> Ask {name}'s guide
                    </div>
                    <p className="mt-1 text-[14px] text-muted-text">About your trip: times, meeting points, what to bring, the hotel. It answers from {name}'s plan and notes.</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                        {SUGGESTIONS.map((s) => (
                            <button key={s} type="button" disabled={!online} onClick={() => submit(s)} className="rounded-full border border-hairline bg-canvas px-3 py-1.5 text-[13px] hover:bg-surface-card disabled:opacity-50">
                                {s}
                            </button>
                        ))}
                    </div>
                </div>
            ) : (
                <ul className="flex flex-col gap-3">
                    {questions.data?.map((q) => (
                        <li key={q.id} className="flex flex-col gap-1.5">
                            <div className="max-w-[85%] self-end rounded-2xl rounded-br-md bg-primary px-3.5 py-2 text-[15px] text-primary-foreground">{q.question}</div>
                            <div className="max-w-[90%] whitespace-pre-wrap rounded-2xl rounded-bl-md bg-surface-card px-3.5 py-2 text-[15px]">
                                {q.failed ? <span className="text-muted-text">The guide couldn't answer that just now. Try again, or ask your guide in person.</span> : q.answer}
                            </div>
                        </li>
                    ))}
                    {ask.isPending && (
                        <li className="flex flex-col gap-1.5">
                            <div className="max-w-[85%] self-end rounded-2xl rounded-br-md bg-primary px-3.5 py-2 text-[15px] text-primary-foreground">{ask.variables}</div>
                            <div className="flex gap-1 self-start rounded-2xl bg-surface-card px-4 py-3" aria-label="The guide is answering">
                                {[0, 1, 2].map((n) => (
                                    <span key={n} className="size-2 animate-bounce rounded-full bg-muted-text" style={{ animationDelay: `${n * 150}ms` }} />
                                ))}
                            </div>
                        </li>
                    )}
                </ul>
            )}
            <div ref={endRef} />
            <form
                className="flex items-end gap-2"
                onSubmit={(e) => {
                    e.preventDefault();
                    submit(text);
                }}
            >
                <Textarea
                    rows={1}
                    maxLength={1000}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            submit(text);
                        }
                    }}
                    placeholder={online ? "Ask about your trip…" : "You're offline"}
                    disabled={!online}
                    className="max-h-32 min-h-11 resize-none"
                    aria-label="Your question"
                />
                <Button type="submit" size="icon" aria-label="Ask" disabled={!online || !text.trim()} loading={ask.isPending}>
                    <Send />
                </Button>
            </form>
        </div>
    );
};
