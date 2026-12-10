import { useCallback, useEffect, useState } from "react";

const supported = typeof window !== "undefined" && "speechSynthesis" in window;

/** "Listen": reads text aloud with the browser's Speech Synthesis (no API cost, §3.4). */
export const useSpeech = () => {
    const [speakingId, setSpeakingId] = useState<string | null>(null);

    useEffect(() => () => {
        if (supported) window.speechSynthesis.cancel();
    }, []);

    const stop = useCallback(() => {
        if (supported) window.speechSynthesis.cancel();
        setSpeakingId(null);
    }, []);

    const speak = useCallback((id: string, text: string, lang: string) => {
        if (!supported || !text) return;
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = lang;
        const voice = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang.toLowerCase()));
        if (voice) utterance.voice = voice;
        utterance.onend = () => setSpeakingId((s) => (s === id ? null : s));
        utterance.onerror = () => setSpeakingId((s) => (s === id ? null : s));
        setSpeakingId(id);
        window.speechSynthesis.speak(utterance);
    }, []);

    const toggle = useCallback((id: string, text: string, lang: string) => (speakingId === id ? stop() : speak(id, text, lang)), [speakingId, speak, stop]);

    return { supported, speakingId, speak, stop, toggle };
};
