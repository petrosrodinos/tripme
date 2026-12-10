import type { z } from 'zod';

export type AiChatMessage = { role: 'user' | 'assistant'; content: string };

export interface AiUsage {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
}

export interface AiTextRequest {
    model: string;
    /** Integration SKU for usage stats, e.g. "summary_short". */
    sku: string;
    system?: string;
    prompt?: string;
    messages?: AiChatMessage[];
    maxOutputTokens?: number;
    temperature?: number;
    signal?: AbortSignal;
    timeoutMs?: number;
}

export interface AiObjectRequest<S extends z.ZodTypeAny> extends AiTextRequest {
    schema: S;
    image?: { data: Buffer; mediaType: string };
}

export interface WebSearchOptions {
    enabled: boolean;
    city?: string;
    country?: string;
}

export interface AiStreamRequest extends AiTextRequest {
    webSearch?: WebSearchOptions;
}

/** Normalized streaming events (provider shapes never leave the adapter). */
export type AiStreamEvent =
    | { type: 'text'; delta: string }
    | { type: 'search'; query?: string }
    | { type: 'search-done' }
    | { type: 'source'; url: string; title?: string }
    | { type: 'finish'; usage: AiUsage; text: string; searches: number };
