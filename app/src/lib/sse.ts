import { environments } from "@/config/environments";
import { ApiError, getAccessToken, refreshSession } from "@/config/api/axios";

export interface SseEvent<T = unknown> {
    event: string;
    data: T;
}

interface StreamOptions {
    method?: "GET" | "POST";
    body?: unknown;
    query?: Record<string, string | number | boolean | undefined>;
    signal?: AbortSignal;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- events are discriminated by the caller
    onEvent: (event: SseEvent<any>) => void;
}

const FRIENDLY: Record<number, string> = {
    429: "You're going a bit fast — try again in a minute.",
    503: "This feature isn't available right now.",
};

/**
 * Streams a server-sent-events endpoint (POST bodies and auth headers are not possible with EventSource).
 * Resolves when the stream ends; rejects with an ApiError for HTTP errors. Aborting resolves quietly.
 */
export async function streamSse(path: string, { method = "GET", body, query, signal, onEvent }: StreamOptions): Promise<void> {
    const url = new URL(path.replace(/^\//, ""), environments.API_URL.endsWith("/") ? environments.API_URL : `${environments.API_URL}/`);
    Object.entries(query ?? {}).forEach(([k, v]) => v !== undefined && url.searchParams.set(k, String(v)));

    const send = async (token: string | null) =>
        fetch(url, {
            method,
            signal,
            headers: { Accept: "text/event-stream", ...(body ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
            body: body ? JSON.stringify(body) : undefined,
        });

    let response: Response;
    try {
        response = await send(await getAccessToken());
        if (response.status === 401) response = await send(await refreshSession());
    } catch (error) {
        if ((error as Error).name === "AbortError") return;
        throw new ApiError(navigator.onLine ? "Couldn't reach TripMe. Please try again." : "You're offline — reconnect and try again.", null);
    }

    if (!response.ok || !response.body) {
        let message = FRIENDLY[response.status];
        if (!message) {
            try {
                const data = await response.json();
                message = Array.isArray(data?.message) ? data.message[0] : data?.message;
            } catch {
                /* not JSON */
            }
        }
        throw new ApiError(message || "Something went wrong. Please try again.", response.status);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    try {
        for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            let index: number;
            while ((index = buffer.indexOf("\n\n")) >= 0) {
                const raw = buffer.slice(0, index);
                buffer = buffer.slice(index + 2);
                const event = raw.match(/^event: ?(.*)$/m)?.[1];
                const data = raw
                    .split("\n")
                    .filter((l) => l.startsWith("data:"))
                    .map((l) => l.replace(/^data: ?/, ""))
                    .join("\n");
                if (!event) continue;
                try {
                    onEvent({ event, data: data ? JSON.parse(data) : null });
                } catch {
                    onEvent({ event, data });
                }
            }
        }
    } catch (error) {
        if ((error as Error).name !== "AbortError") throw error;
    }
}
