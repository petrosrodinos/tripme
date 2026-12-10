import { useCallback, useEffect, useRef, useState } from "react";

interface RecognitionResult {
    isFinal: boolean;
    0: { transcript: string };
}
interface RecognitionEvent {
    resultIndex: number;
    results: ArrayLike<RecognitionResult>;
}
interface Recognition {
    lang: string;
    continuous: boolean;
    interimResults: boolean;
    onresult: ((e: RecognitionEvent) => void) | null;
    onerror: ((e: { error: string }) => void) | null;
    onend: (() => void) | null;
    start: () => void;
    stop: () => void;
    abort: () => void;
}
type RecognitionCtor = new () => Recognition;

const Ctor: RecognitionCtor | undefined =
    typeof window === "undefined" ? undefined : ((window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: RecognitionCtor }).webkitSpeechRecognition);

interface UseDictationOptions {
    lang: string;
    /** Called with each recognised chunk of text (final results only). */
    onText: (text: string) => void;
    /** Called with the not-yet-final transcript while speaking ("" when it settles). */
    onInterim?: (text: string) => void;
    onError?: (error: string) => void;
}

/** Speech-to-text with the browser's Speech Recognition (no API cost). `supported` is false where unavailable (e.g. Firefox). */
export const useDictation = ({ lang, onText, onInterim, onError }: UseDictationOptions) => {
    const [listening, setListening] = useState(false);
    const recRef = useRef<Recognition | null>(null);
    const cb = useRef({ onText, onInterim, onError });
    cb.current = { onText, onInterim, onError };

    const stop = useCallback(() => recRef.current?.stop(), []);

    const start = useCallback(() => {
        if (!Ctor || recRef.current) return;
        const rec = new Ctor();
        rec.lang = lang;
        rec.continuous = true;
        rec.interimResults = true;
        rec.onresult = (e) => {
            let interim = "";
            for (let i = e.resultIndex; i < e.results.length; i++) {
                const r = e.results[i];
                if (r.isFinal) cb.current.onText(r[0].transcript);
                else interim += r[0].transcript;
            }
            cb.current.onInterim?.(interim);
        };
        rec.onerror = (e) => {
            if (e.error !== "aborted" && e.error !== "no-speech") cb.current.onError?.(e.error);
        };
        rec.onend = () => {
            recRef.current = null;
            setListening(false);
            cb.current.onInterim?.("");
        };
        recRef.current = rec;
        setListening(true);
        try {
            rec.start();
        } catch {
            recRef.current = null;
            setListening(false);
        }
    }, [lang]);

    const toggle = useCallback(() => (recRef.current ? stop() : start()), [start, stop]);

    useEffect(() => () => recRef.current?.abort(), []);

    return { supported: !!Ctor, listening, start, stop, toggle };
};
