import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createOpenAI } from '@ai-sdk/openai';
import { generateText, Output, streamText, type LanguageModel, type ModelMessage } from 'ai';
import type { z } from 'zod';
import { IntegrationCallService } from '@/core/observability/integration-call.service';
import { Integrations } from '@/core/observability/observability.constants';
import { IntegrationUnavailableError } from '@/core/observability/observability.errors';
import type { AiObjectRequest, AiStreamEvent, AiStreamRequest, AiTextRequest, AiUsage } from './interfaces/ai.interface';

const toUsage = (u: any): AiUsage => ({
    inputTokens: u?.inputTokens ?? 0,
    outputTokens: u?.outputTokens ?? 0,
    totalTokens: u?.totalTokens ?? (u?.inputTokens ?? 0) + (u?.outputTokens ?? 0),
});

/**
 * AI provider adapter (AI SDK). Provider and models are config-driven; callers pass a model id from
 * config and never touch the SDK directly.
 */
@Injectable()
export class AiService {
    private readonly logger = new Logger(AiService.name);
    private readonly provider: ReturnType<typeof createOpenAI> | null;

    constructor(
        private readonly config: ConfigService,
        private readonly calls: IntegrationCallService,
    ) {
        const apiKey = this.config.get<string>('OPENAI_API_KEY');
        this.provider = apiKey ? createOpenAI({ apiKey }) : null;
    }

    get models() {
        return {
            summary: this.config.get<string>('AI_SUMMARY_MODEL') ?? 'gpt-5.4-mini',
            qa: this.config.get<string>('AI_QA_MODEL') ?? 'gpt-5.4-mini',
            planner: this.config.get<string>('AI_PLANNER_MODEL') ?? 'gpt-5.4-mini',
            vision: this.config.get<string>('AI_VISION_MODEL') ?? 'gpt-5.4-mini',
        };
    }

    /** False when AI is disabled by config, has no key, or its circuit/budget blocks calls. */
    isAvailable(): boolean {
        return this.config.get('AI_ENABLED') !== false && !!this.provider && this.calls.isAvailable(Integrations.AI);
    }

    webSearchAvailable(): boolean {
        return this.config.get('WEB_SEARCH_ENABLED') !== false && !!this.provider && this.calls.isAvailable(Integrations.WEB_SEARCH);
    }

    private model(id: string): LanguageModel {
        if (!this.provider || this.config.get('AI_ENABLED') === false) throw new IntegrationUnavailableError(Integrations.AI, 'disabled');
        return this.provider(id);
    }

    private promptParts(req: AiTextRequest) {
        if (req.messages?.length) return { messages: req.messages as ModelMessage[] };
        return { prompt: req.prompt ?? '' };
    }

    async generateText(req: AiTextRequest): Promise<{ text: string; usage: AiUsage; model: string }> {
        const model = this.model(req.model);
        const result = await this.calls.track(
            Integrations.AI,
            req.sku,
            (signal) =>
                generateText({
                    model,
                    system: req.system,
                    ...this.promptParts(req),
                    maxOutputTokens: req.maxOutputTokens,
                    temperature: req.temperature,
                    abortSignal: signal,
                    maxRetries: 0,
                } as any),
            { timeoutMs: req.timeoutMs ?? 30000, retries: 1, tokens: (r: any) => r.usage?.totalTokens ?? 0, signal: req.signal },
        );
        return { text: result.text.trim(), usage: toUsage(result.usage), model: req.model };
    }

    /** Structured output validated against a Zod schema; optionally with one image (vision). */
    async generateObject<S extends z.ZodTypeAny>(req: AiObjectRequest<S>): Promise<{ object: z.infer<S>; usage: AiUsage; model: string }> {
        const model = this.model(req.model);
        const parts = req.image
            ? {
                  messages: [
                      {
                          role: 'user',
                          content: [
                              { type: 'text', text: req.prompt ?? '' },
                              { type: 'image', image: req.image.data, mediaType: req.image.mediaType },
                          ],
                      },
                  ] as ModelMessage[],
              }
            : this.promptParts(req);
        const result = await this.calls.track(
            Integrations.AI,
            req.sku,
            (signal) =>
                generateText({
                    model,
                    system: req.system,
                    ...parts,
                    output: Output.object({ schema: req.schema }),
                    maxOutputTokens: req.maxOutputTokens,
                    temperature: req.temperature,
                    abortSignal: signal,
                    maxRetries: 0,
                } as any),
            { timeoutMs: req.timeoutMs ?? 45000, retries: 1, tokens: (r: any) => r.usage?.totalTokens ?? 0, signal: req.signal },
        );
        return { object: (result as any).output as z.infer<S>, usage: toUsage(result.usage), model: req.model };
    }

    /**
     * Streams text, optionally with the provider's native web-search tool. Emits normalized events.
     * The caller owns timing/usage accounting via the final `finish` event.
     */
    async *stream(req: AiStreamRequest): AsyncGenerator<AiStreamEvent> {
        if (!this.calls.isAvailable(Integrations.AI)) throw new IntegrationUnavailableError(Integrations.AI);
        const model = this.model(req.model);
        const useSearch = !!req.webSearch?.enabled && !!this.provider;
        const tools = useSearch
            ? {
                  web_search: (this.provider as any).tools.webSearch({
                      searchContextSize: 'low',
                      ...(req.webSearch?.country || req.webSearch?.city
                          ? { userLocation: { type: 'approximate', city: req.webSearch?.city, country: req.webSearch?.country } }
                          : {}),
                  }),
              }
            : undefined;
        const started = Date.now();
        let text = '';
        let searches = 0;
        let failed: unknown = null;
        try {
            const result = streamText({
                model,
                system: req.system,
                ...this.promptParts(req),
                tools,
                maxOutputTokens: req.maxOutputTokens,
                temperature: req.temperature,
                abortSignal: req.signal,
                maxRetries: 1,
            } as any);
            for await (const part of result.fullStream as AsyncIterable<any>) {
                switch (part.type) {
                    case 'text-delta': {
                        const delta = part.text ?? part.delta ?? '';
                        if (delta) {
                            text += delta;
                            yield { type: 'text', delta };
                        }
                        break;
                    }
                    case 'tool-input-start':
                        if (part.toolName === 'web_search') yield { type: 'search' };
                        break;
                    case 'tool-result':
                        if (part.toolName === 'web_search') {
                            searches++;
                            const q = part.output?.action?.queries?.[0] ?? part.output?.action?.query;
                            this.calls.recordCall(Integrations.WEB_SEARCH, 'native_web_search', 0, null);
                            yield { type: 'search-done' };
                            if (q) yield { type: 'search', query: q };
                        }
                        break;
                    case 'source':
                        if (part.sourceType === 'url' && part.url) yield { type: 'source', url: part.url, title: part.title };
                        break;
                    case 'error':
                        throw part.error instanceof Error ? part.error : new Error(String(part.error?.message ?? part.error));
                }
            }
            const usage = toUsage(await result.usage);
            this.calls.recordCall(Integrations.AI, req.sku, Date.now() - started, null, usage.totalTokens);
            yield { type: 'finish', usage, text, searches };
        } catch (e) {
            failed = e;
            if (!req.signal?.aborted) this.calls.recordCall(Integrations.AI, req.sku, Date.now() - started, e);
            throw e;
        } finally {
            if (failed) this.logger.warn(`AI stream ${req.sku} ended with error: ${(failed as Error)?.message}`);
        }
    }
}
