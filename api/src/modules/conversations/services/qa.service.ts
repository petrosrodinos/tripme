import { ConflictException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { Prisma, type Place, type PlaceConversation, type PlaceConversationMessage } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { UsageService } from '@/core/observability/usage.service';
import { UsageMetrics } from '@/core/observability/observability.constants';
import { isDegradation } from '@/core/observability/observability.errors';
import { AiService } from '@/integrations/ai/ai.service';
import { CATEGORIES } from '@/shared/config/categories/categories.config';
import { ErrorCodes } from '@/shared/config/error-codes';
import { Limits } from '@/shared/config/limits/limits.config';
import { normalizeLanguage } from '@/shared/config/languages/languages.config';
import { domainOf, truncate } from '@/shared/utils/text/text-similarity.utils';
import { PlaceSourcesService, type SourceBundle, type WikiArticle } from '@/modules/places/services/place-sources.service';
import { PlaceStoreService } from '@/modules/places/services/place-store.service';
import { SummariesService } from '@/modules/places/services/summaries.service';
import { FOLLOWUPS_MARKER, QA_PROMPT_VERSION, qaSystemPrompt } from '../qa.prompt';
import { AgencyContextService, type AgencyGrounding } from '@/modules/agency-context/agency-context.service';

export interface Citation {
    title: string;
    url: string;
    domain: string;
    source: 'WEB' | 'WIKIPEDIA' | 'GOOGLE' | 'WIKIDATA' | 'AGENCY';
    retrieved_at: string;
}

export type QaEvent =
    | { event: 'conversation'; data: unknown }
    | { event: 'user_message'; data: unknown }
    | { event: 'assistant_message'; data: unknown }
    | { event: 'status'; data: { status: 'thinking' | 'searching' | 'reading' | 'writing'; query?: string; count?: number } }
    | { event: 'delta'; data: { text: string } }
    | { event: 'done'; data: { message: unknown; suggestions: string[]; web_search_unavailable: boolean } }
    | { event: 'error'; data: { message: string; code?: string; message_id?: string } };

/** Strips inline markdown links / bare URLs the model may still emit (sources are shown as chips). */
export function cleanAnswer(text: string): string {
    return text
        .replace(/\s*\(\[([^\]]+)\]\((https?:[^)]+)\)\)/g, '')
        .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '$1')
        .replace(/\s*\(?https?:\/\/[^\s)]+\)?/g, '')
        .replace(/[ \t]+\n/g, '\n')
        .trim();
}

/**
 * Place Q&A (§3.5, §6.5): grounded on the place's source snapshots + cached summary + the last 20
 * messages, with provider-native web search. Streams events to the caller; partial answers are kept
 * as STOPPED when the client disconnects, FAILED (retryable) on errors.
 */
@Injectable()
export class QaService {
    private readonly logger = new Logger(QaService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly ai: AiService,
        private readonly sources: PlaceSourcesService,
        private readonly store: PlaceStoreService,
        private readonly summaries: SummariesService,
        private readonly usage: UsageService,
        private readonly agencyContext: AgencyContextService,
    ) {}

    assertAvailable() {
        if (!this.ai.isAvailable()) {
            throw new ServiceUnavailableException({ message: 'Questions are unavailable right now', code: ErrorCodes.Conversations.AI_UNAVAILABLE });
        }
    }

    async ownedConversation(userId: string, id: string): Promise<PlaceConversation> {
        const c = await this.prisma.placeConversation.findFirst({ where: { id, user_uuid: userId } });
        if (!c) throw new NotFoundException({ message: 'Conversation not found', code: 'conversation_not_found' });
        return c;
    }

    assertCapacity(conversation: PlaceConversation, adding = 2) {
        if (conversation.message_count + adding > Limits.qa.maxMessagesPerConversation) {
            throw new ConflictException({
                message: 'This conversation is full — start a new conversation to keep asking',
                code: ErrorCodes.Conversations.MESSAGE_LIMIT_REACHED,
            });
        }
    }

    async createConversation(userId: string, placeId: string, firstQuestion?: string) {
        const place = await this.store.getOrThrow(placeId);
        return this.prisma.placeConversation.create({
            data: { user_uuid: userId, place_uuid: place.id, title: firstQuestion ? truncate(firstQuestion, 80) : `About ${truncate(place.name, 70)}`, message_count: 0 },
        });
    }

    /** Stores the user question and streams the answer. */
    async *ask(userId: string, conversation: PlaceConversation, content: string, rawLang: string | undefined, signal: AbortSignal): AsyncGenerator<QaEvent> {
        this.assertCapacity(conversation);
        const isFirst = conversation.message_count === 0;
        const userMessage = await this.prisma.$transaction(async (tx) => {
            const m = await tx.placeConversationMessage.create({ data: { conversation_uuid: conversation.id, role: 'USER', content, status: 'COMPLETE' } });
            await tx.placeConversation.update({
                where: { id: conversation.id },
                data: { message_count: { increment: 1 }, last_message_at: m.created_at, ...(isFirst ? { title: truncate(content, 80) } : {}) },
            });
            return m;
        });
        yield { event: 'user_message', data: this.toMessage(userMessage) };
        yield* this.answer(userId, conversation, rawLang, signal);
    }

    /** Retry replaces the last failed / stopped answer. */
    async *retry(userId: string, conversation: PlaceConversation, messageId: string, rawLang: string | undefined, signal: AbortSignal): AsyncGenerator<QaEvent> {
        const msg = await this.prisma.placeConversationMessage.findFirst({ where: { id: messageId, conversation_uuid: conversation.id, role: 'ASSISTANT' } });
        if (!msg) throw new NotFoundException('Message not found');
        const last = await this.prisma.placeConversationMessage.findFirst({ where: { conversation_uuid: conversation.id }, orderBy: { created_at: 'desc' } });
        if (last?.id !== msg.id || (msg.status !== 'FAILED' && msg.status !== 'STOPPED')) {
            throw new ConflictException({ message: 'Only the latest failed or stopped answer can be retried', code: 'retry_not_allowed' });
        }
        await this.prisma.$transaction([
            this.prisma.placeConversationMessage.delete({ where: { id: msg.id } }),
            this.prisma.placeConversation.update({ where: { id: conversation.id }, data: { message_count: { decrement: 1 } } }),
        ]);
        yield* this.answer(userId, { ...conversation, message_count: conversation.message_count - 1 }, rawLang, signal);
    }

    private async *answer(userId: string, conversation: PlaceConversation, rawLang: string | undefined, signal: AbortSignal): AsyncGenerator<QaEvent> {
        const started = Date.now();
        const prefs = await this.prisma.userPreference.findUnique({ where: { user_uuid: userId }, select: { language: true } });
        const language = normalizeLanguage(rawLang ?? prefs?.language);
        const place = await this.store.getOrThrow(conversation.place_uuid);

        const assistant = await this.prisma.placeConversationMessage.create({
            data: { conversation_uuid: conversation.id, role: 'ASSISTANT', status: 'STREAMING', model: this.ai.models.qa, prompt_version: QA_PROMPT_VERSION },
        });
        await this.prisma.placeConversation.update({ where: { id: conversation.id }, data: { message_count: { increment: 1 }, last_message_at: assistant.created_at } });
        yield { event: 'assistant_message', data: this.toMessage(assistant) };
        yield { event: 'status', data: { status: 'thinking' } };

        let raw = '';
        let emitted = 0;
        let searches = 0;
        const webSources = new Map<string, Citation>();
        let usage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
        let webSearchUnavailable: boolean;
        let bundle: SourceBundle | null = null;
        let agency: AgencyGrounding | null;

        try {
            const [b, summary, history, grounding] = await Promise.all([
                this.sources.ensure(place, language),
                this.summaries.getCached(place.id, language, 'SHORT'),
                this.prisma.placeConversationMessage.findMany({
                    where: { conversation_uuid: conversation.id, id: { not: assistant.id }, status: { in: ['COMPLETE', 'STOPPED'] } },
                    orderBy: { created_at: 'desc' },
                    take: Limits.qa.historyMessages,
                }),
                this.agencyContext.forUser(userId).catch(() => null),
            ]);
            bundle = b;
            agency = grounding?.entries.length ? grounding : null;
            const articles = await this.sources.articles(place, b, language, Limits.qa.groundingChars);
            const webSearch = this.ai.webSearchAvailable();
            webSearchUnavailable = !webSearch;
            const placeContext = this.buildContext(place, b, articles, summary?.status === 'READY' ? summary.content : null);
            const context = agency ? `AGENCY NOTES (from ${agency.organization}):\n${AgencyContextService.format(agency)}\n\n${placeContext}` : placeContext;
            const messages = history
                .reverse()
                .filter((m) => m.content.trim())
                .map((m) => ({ role: m.role === 'USER' ? ('user' as const) : ('assistant' as const), content: m.content }));
            // The context goes with the latest question so the model always sees it.
            const lastUser = messages.length - 1;
            if (lastUser >= 0 && messages[lastUser].role === 'user') {
                messages[lastUser] = { role: 'user', content: `PLACE CONTEXT:\n${context}\n\nQUESTION:\n${messages[lastUser].content}` };
            }

            for await (const ev of this.ai.stream({
                model: this.ai.models.qa,
                sku: 'place_qa',
                system: qaSystemPrompt(place.name, language, webSearch, agency?.organization),
                messages,
                maxOutputTokens: Limits.qa.maxOutputTokens,
                signal,
                webSearch: { enabled: webSearch, city: place.city ?? undefined, country: place.country_code ?? undefined },
            })) {
                if (ev.type === 'search') {
                    yield { event: 'status', data: { status: 'searching', query: ev.query } };
                } else if (ev.type === 'search-done') {
                    searches++;
                } else if (ev.type === 'source') {
                    if (!webSources.has(ev.url) && webSources.size < 8) {
                        webSources.set(ev.url, { title: ev.title || domainOf(ev.url) || ev.url, url: ev.url, domain: domainOf(ev.url) ?? '', source: 'WEB', retrieved_at: new Date().toISOString() });
                        yield { event: 'status', data: { status: 'reading', count: webSources.size } };
                    }
                } else if (ev.type === 'text') {
                    raw += ev.delta;
                    // Emit everything except a possible (partial) follow-ups marker at the end.
                    const markerAt = raw.indexOf(FOLLOWUPS_MARKER);
                    const safeEnd = markerAt >= 0 ? markerAt : this.safePrefixLength(raw);
                    if (safeEnd > emitted) {
                        yield { event: 'delta', data: { text: raw.slice(emitted, safeEnd) } };
                        emitted = safeEnd;
                    }
                } else if (ev.type === 'finish') {
                    usage = ev.usage;
                }
            }

            const { answer, suggestions } = this.splitFollowups(raw);
            if (emitted < answer.length) yield { event: 'delta', data: { text: answer.slice(emitted) } };
            const citations = this.citations(bundle, [...webSources.values()], agency);
            const final = await this.prisma.placeConversationMessage.update({
                where: { id: assistant.id },
                data: {
                    content: cleanAnswer(answer),
                    status: 'COMPLETE',
                    citations: citations as unknown as Prisma.InputJsonValue,
                    used_web_search: searches > 0 || webSources.size > 0,
                    web_search_unavailable: webSearchUnavailable,
                    tokens_in: usage.inputTokens,
                    tokens_out: usage.outputTokens,
                    latency_ms: Date.now() - started,
                },
            });
            this.record(searches, usage.totalTokens, Date.now() - started, false);
            this.logger.log(`qa conversation=${conversation.id} searches=${searches} sources=${webSources.size} tokens=${usage.totalTokens} ms=${Date.now() - started}`);
            yield { event: 'done', data: { message: this.toMessage(final), suggestions, web_search_unavailable: webSearchUnavailable } };
        } catch (e) {
            const stopped = signal.aborted;
            const { answer } = this.splitFollowups(raw);
            const final = await this.prisma.placeConversationMessage
                .update({
                    where: { id: assistant.id },
                    data: {
                        content: cleanAnswer(answer),
                        status: stopped ? 'STOPPED' : 'FAILED',
                        citations: (stopped ? this.citations(bundle, [...webSources.values()]) : []) as unknown as Prisma.InputJsonValue,
                        used_web_search: searches > 0,
                        latency_ms: Date.now() - started,
                    },
                })
                .catch(() => null);
            if (stopped) {
                this.record(searches, usage.totalTokens, Date.now() - started, false);
                return;
            }
            this.record(searches, usage.totalTokens, Date.now() - started, true);
            this.logger.warn(`qa failed conversation=${conversation.id}: ${(e as Error).message}`);
            yield {
                event: 'error',
                data: {
                    message: isDegradation(e) ? 'Questions are unavailable right now' : 'Something went wrong while answering. Try again.',
                    code: isDegradation(e) ? ErrorCodes.Conversations.AI_UNAVAILABLE : 'answer_failed',
                    message_id: final?.id ?? assistant.id,
                },
            };
        }
    }

    private record(searches: number, tokens: number, latency: number, failed: boolean) {
        this.usage.increment(UsageMetrics.QA_QUESTIONS);
        if (failed) this.usage.increment(UsageMetrics.QA_FAILED);
        if (searches) this.usage.increment(UsageMetrics.QA_WEB_SEARCHES, undefined, searches);
        if (tokens) this.usage.increment(UsageMetrics.QA_TOKENS, undefined, tokens);
        this.usage.increment(UsageMetrics.QA_LATENCY_MS, undefined, latency);
    }

    /** Length of `raw` that cannot be the start of the follow-ups marker. */
    private safePrefixLength(raw: string) {
        for (let k = Math.min(FOLLOWUPS_MARKER.length - 1, raw.length); k > 0; k--) {
            if (FOLLOWUPS_MARKER.startsWith(raw.slice(raw.length - k))) return raw.length - k;
        }
        return raw.length;
    }

    private splitFollowups(raw: string): { answer: string; suggestions: string[] } {
        const at = raw.indexOf(FOLLOWUPS_MARKER);
        if (at < 0) return { answer: raw.trimEnd(), suggestions: [] };
        const suggestions = raw
            .slice(at + FOLLOWUPS_MARKER.length)
            .split('|')
            .map((s) => s.replace(/^[\s\-•\d.]+/, '').trim())
            .filter((s) => s.length > 3 && s.length <= 120)
            .slice(0, 3);
        return { answer: raw.slice(0, at).trimEnd(), suggestions };
    }

    private citations(bundle: SourceBundle | null, web: Citation[], agency?: AgencyGrounding | null): Citation[] {
        const out: Citation[] = [...web];
        if (agency) out.unshift({ title: `${agency.organization} trip notes`, url: '', domain: '', source: 'AGENCY', retrieved_at: new Date().toISOString() });
        if (bundle?.wikipedia) {
            const w = bundle.wikipedia.data;
            out.push({ title: `Wikipedia: ${w.title}`, url: w.url, domain: domainOf(w.url) ?? 'wikipedia.org', source: 'WIKIPEDIA', retrieved_at: bundle.wikipedia.fetched_at.toISOString() });
        }
        if (bundle?.google?.data.google_maps_uri) {
            out.push({ title: 'Google Maps', url: bundle.google.data.google_maps_uri, domain: 'maps.google.com', source: 'GOOGLE', retrieved_at: bundle.google.fetched_at.toISOString() });
        }
        if (bundle?.wikidata) {
            out.push({ title: 'Wikidata', url: bundle.wikidata.data.url, domain: 'wikidata.org', source: 'WIKIDATA', retrieved_at: bundle.wikidata.fetched_at.toISOString() });
        }
        return out;
    }

    private buildContext(place: Place, b: SourceBundle, articles: WikiArticle[], summary: string | null): string {
        const g = b.google?.data;
        const w = b.wikipedia?.data;
        const f = b.wikidata?.data;
        const lines = [
            `Name: ${g?.name || place.name}`,
            `Category: ${CATEGORIES[place.primary_category as keyof typeof CATEGORIES]?.label ?? place.primary_category}`,
            `Coordinates: ${place.lat.toFixed(5)}, ${place.lng.toFixed(5)}`,
            (g?.address || place.city) && `Address: ${g?.address ?? [place.city, place.country].filter(Boolean).join(', ')}`,
            g?.hours?.weekday_text?.length && `Opening hours (Google, retrieved ${b.google!.fetched_at.toISOString().slice(0, 10)}): ${g.hours.weekday_text.join('; ')}`,
            g?.business_status && g.business_status !== 'OPERATIONAL' && `Business status (Google): ${g.business_status}`,
            g?.website && `Official website: ${g.website}`,
            g?.phone && `Phone: ${g.phone}`,
            g?.wheelchair_accessible_entrance != null && `Wheelchair-accessible entrance: ${g.wheelchair_accessible_entrance ? 'yes' : 'no'}`,
            g?.rating && `Google rating: ${g.rating} (${g.rating_count ?? 0} reviews)`,
            g?.editorial_summary && `Google editorial summary: ${g.editorial_summary}`,
            f?.inception && `Built/founded (Wikidata): ${f.inception}`,
            f?.architects.length && `Architect (Wikidata): ${f.architects.join(', ')}`,
            f?.heritage.length && `Heritage designation (Wikidata): ${f.heritage.join(', ')}`,
            f?.height_m && `Height (Wikidata): ${f.height_m} m`,
            ...(articles.length
                ? articles.map((a) => `Wikipedia article "${a.title}" (${a.lang}; translate as needed):\n${a.text}`)
                : [w && `Wikipedia extract ("${w.title}"):\n${truncate(w.extract, 3500)}`]),
            summary && `Current AI summary shown to the user:\n${summary}`,
        ].filter(Boolean);
        return lines.join('\n');
    }

    toMessage(m: PlaceConversationMessage) {
        return {
            id: m.id,
            conversation_id: m.conversation_uuid,
            role: m.role,
            content: m.content,
            citations: m.citations,
            status: m.status,
            used_web_search: m.used_web_search,
            web_search_unavailable: m.web_search_unavailable,
            created_at: m.created_at,
        };
    }
}
