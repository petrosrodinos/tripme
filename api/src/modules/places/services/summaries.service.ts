import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { Prisma, type Place, type PlaceSummary, type SummaryLength } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { JobsService } from '@/core/jobs/jobs.service';
import { JobPriorities, JobTypes } from '@/core/jobs/jobs.constants';
import { UsageService } from '@/core/observability/usage.service';
import { UsageMetrics } from '@/core/observability/observability.constants';
import { isDegradation } from '@/core/observability/observability.errors';
import { AiService } from '@/integrations/ai/ai.service';
import { CATEGORIES } from '@/shared/config/categories/categories.config';
import { languageName, normalizeLanguage } from '@/shared/config/languages/languages.config';
import { Limits } from '@/shared/config/limits/limits.config';
import { RateLimitService } from '@/shared/services/rate-limit/rate-limit.service';
import { sleep } from '@/shared/utils/http/http.utils';
import { wordCount } from '@/shared/utils/text/text-similarity.utils';
import { PlaceEvents, type SummaryPrewarmRequestedEvent } from '../places.events';
import { PlaceSourcesService, type SourceBundle } from './place-sources.service';
import { PlaceStoreService } from './place-store.service';

export const SUMMARY_PROMPT_VERSION = Limits.summary.promptVersion;
const STALE_GENERATING_MS = 90_000;
const MIN_SOURCE_CHARS = 60;

export interface SourceRef {
    source: 'WIKIPEDIA' | 'GOOGLE' | 'WIKIDATA';
    title: string;
    url?: string;
}

export type SummaryState = 'READY' | 'NO_SOURCES' | 'UNAVAILABLE' | 'FAILED' | 'HIDDEN';

export interface SummaryResult {
    status: SummaryState;
    place_id: string;
    language: string;
    length: SummaryLength;
    content: string | null;
    source_refs: SourceRef[];
    uses_wikipedia: boolean;
    model: string | null;
    generated_at: string | null;
    cached: boolean;
    thin_sources?: boolean;
}

interface GroundingContext {
    text: string;
    refs: SourceRef[];
    usesWikipedia: boolean;
    chars: number;
}

/**
 * AI summaries (§3.4, §6.3): generated once per place + language + length + prompt version, grounded
 * only on retrieved source text, deduplicated across concurrent requests, streamed on first generation.
 */
@Injectable()
export class SummariesService implements OnModuleInit {
    private readonly logger = new Logger(SummariesService.name);
    private readonly inflight = new Map<string, Promise<SummaryResult>>();

    constructor(
        private readonly prisma: PrismaService,
        private readonly ai: AiService,
        private readonly sources: PlaceSourcesService,
        private readonly store: PlaceStoreService,
        private readonly jobs: JobsService,
        private readonly usage: UsageService,
        private readonly rateLimit: RateLimitService,
    ) {}

    onModuleInit() {
        const handler = async (payload: { placeId: string; language: string; length?: SummaryLength; force?: boolean }) => {
            const result = await this.getOrGenerate(payload.placeId, payload.language, payload.length ?? 'SHORT', { fromJob: true, force: !!payload.force });
            if (result.status === 'UNAVAILABLE') throw new Error('AI unavailable; will retry');
            if (result.status === 'FAILED') throw new Error('Summary generation failed');
        };
        this.jobs.registerHandler(JobTypes.SUMMARY_PREWARM, handler);
        this.jobs.registerHandler(JobTypes.SUMMARY_REGENERATE, handler);
    }

    /** Pre-warming (§6.3 step 7): queue short summaries for notable places that don't have one yet. */
    @OnEvent(PlaceEvents.SUMMARY_PREWARM_REQUESTED, { async: true })
    async onPrewarm(event: SummaryPrewarmRequestedEvent) {
        try {
            if (!this.ai.isAvailable() || !event.placeIds.length) return;
            const language = normalizeLanguage(event.language);
            const existing = await this.prisma.placeSummary.findMany({
                where: { place_uuid: { in: event.placeIds }, language, length: 'SHORT', prompt_version: SUMMARY_PROMPT_VERSION, status: { in: ['READY', 'NO_SOURCES', 'HIDDEN'] } },
                select: { place_uuid: true },
            });
            const done = new Set(existing.map((e) => e.place_uuid));
            await this.queue(
                event.placeIds.filter((id) => !done.has(id)),
                language,
                JobPriorities.NORMAL,
            );
        } catch (e) {
            this.logger.warn(`Prewarm failed: ${(e as Error).message}`);
        }
    }

    async queue(placeIds: string[], language: string, priority: number = JobPriorities.LOW) {
        return this.jobs.enqueueMany(
            placeIds.map((placeId) => ({
                type: JobTypes.SUMMARY_PREWARM,
                payload: { placeId, language, length: 'SHORT' },
                dedupeKey: `summary:${placeId}:${language}:SHORT`,
                priority,
                maxAttempts: 3,
            })),
        );
    }

    async getCached(placeId: string, language: string, length: SummaryLength): Promise<PlaceSummary | null> {
        return this.prisma.placeSummary.findUnique({
            where: { place_uuid_language_length_prompt_version: { place_uuid: placeId, language, length, prompt_version: SUMMARY_PROMPT_VERSION } },
        });
    }

    /**
     * Returns the cached summary or generates it. `onDelta` streams text on first generation.
     * Concurrent callers share one generation: an in-process promise map, backed by inserting a
     * GENERATING row first (unique constraint) so a second request waits for / re-reads the first.
     */
    async getOrGenerate(
        placeId: string,
        rawLanguage: string,
        length: SummaryLength,
        opts: { userId?: string; onDelta?: (t: string) => void; onStatus?: (s: string) => void; fromJob?: boolean; force?: boolean } = {},
    ): Promise<SummaryResult> {
        const language = normalizeLanguage(rawLanguage);
        const cached = await this.getCached(placeId, language, length);
        if (cached && !opts.force && (cached.status === 'READY' || cached.status === 'NO_SOURCES' || cached.status === 'HIDDEN')) {
            this.usage.increment(UsageMetrics.SUMMARY_CACHE_HIT);
            return this.toResult(cached, true);
        }
        const key = `${placeId}:${language}:${length}`;
        const running = this.inflight.get(key);
        if (running) return running;

        const promise = this.generate(placeId, language, length, cached, opts).finally(() => this.inflight.delete(key));
        this.inflight.set(key, promise);
        return promise;
    }

    private async generate(
        placeId: string,
        language: string,
        length: SummaryLength,
        existing: PlaceSummary | null,
        opts: { userId?: string; onDelta?: (t: string) => void; onStatus?: (s: string) => void; fromJob?: boolean; force?: boolean },
    ): Promise<SummaryResult> {
        if (!this.ai.isAvailable()) return this.unavailable(placeId, language, length);

        // Claim the generation through the unique row.
        const claimed = await this.claim(placeId, language, length, existing, !!opts.force);
        if (!claimed) {
            // Another process is generating: wait for it.
            for (let i = 0; i < 40; i++) {
                await sleep(500);
                const row = await this.getCached(placeId, language, length);
                if (row && row.status !== 'GENERATING') return this.toResult(row, true);
            }
            return this.unavailable(placeId, language, length);
        }

        if (opts.userId && !opts.fromJob) {
            // Cache misses only (§7.1): 40 generations / hour / user.
            if (!this.rateLimit.tryConsume(`summary:${opts.userId}`, Limits.summary.cacheMissesPerHour, 3600_000)) {
                await this.prisma.placeSummary.delete({ where: { id: claimed.id } }).catch(() => undefined);
                return { ...this.unavailable(placeId, language, length), status: 'UNAVAILABLE' };
            }
        }

        try {
            opts.onStatus?.('gathering_sources');
            const place = await this.store.getOrThrow(placeId);
            const bundle = await this.sources.ensure(place, language);
            const grounding = await this.buildGrounding(place, language, bundle, length);

            if (grounding.chars < MIN_SOURCE_CHARS) {
                const row = await this.prisma.placeSummary.update({
                    where: { id: claimed.id },
                    data: { status: 'NO_SOURCES', content: '', source_refs: [] as unknown as Prisma.InputJsonValue, generated_at: new Date() },
                });
                this.usage.increment(UsageMetrics.SUMMARY_NO_SOURCES);
                return this.toResult(row, false);
            }

            opts.onStatus?.('writing');
            const thin = grounding.chars < 400;
            const { system, prompt } = this.buildPrompt(place.name, language, length, grounding.text, thin);
            const model = this.ai.models.summary;
            let content = '';
            if (opts.onDelta) {
                for await (const ev of this.ai.stream({ model, sku: `summary_${length.toLowerCase()}`, system, prompt, maxOutputTokens: length === 'SHORT' ? 400 : 900 })) {
                    if (ev.type === 'text') {
                        content += ev.delta;
                        opts.onDelta(ev.delta);
                    }
                }
            } else {
                const r = await this.ai.generateText({ model, sku: `summary_${length.toLowerCase()}`, system, prompt, maxOutputTokens: length === 'SHORT' ? 400 : 900 });
                content = r.text;
            }
            content = content.trim();
            if (/^NO_SOURCES\b/.test(content) || !content) {
                const row = await this.prisma.placeSummary.update({ where: { id: claimed.id }, data: { status: 'NO_SOURCES', content: '', generated_at: new Date() } });
                this.usage.increment(UsageMetrics.SUMMARY_NO_SOURCES);
                return this.toResult(row, false);
            }
            const row = await this.prisma.placeSummary.update({
                where: { id: claimed.id },
                data: {
                    status: 'READY',
                    content,
                    source_refs: grounding.refs as unknown as Prisma.InputJsonValue,
                    model,
                    generated_at: new Date(),
                    error: null,
                },
            });
            this.usage.increment(UsageMetrics.SUMMARY_GENERATED, length);
            this.logger.log(`summary place=${placeId} lang=${language} length=${length} words=${wordCount(content)} status=READY`);
            return { ...this.toResult(row, false), thin_sources: thin };
        } catch (e) {
            const degraded = isDegradation(e);
            this.logger.warn(`Summary generation failed for ${placeId}: ${(e as Error).message}`);
            this.usage.increment(UsageMetrics.SUMMARY_FAILED);
            if (degraded) {
                await this.prisma.placeSummary.delete({ where: { id: claimed.id } }).catch(() => undefined);
                return this.unavailable(placeId, language, length);
            }
            const row = await this.prisma.placeSummary.update({
                where: { id: claimed.id },
                data: { status: 'FAILED', error: String((e as Error).message).slice(0, 500), generated_at: new Date() },
            });
            return this.toResult(row, false);
        }
    }

    private async claim(placeId: string, language: string, length: SummaryLength, existing: PlaceSummary | null, force: boolean): Promise<PlaceSummary | null> {
        const where = { place_uuid_language_length_prompt_version: { place_uuid: placeId, language, length, prompt_version: SUMMARY_PROMPT_VERSION } };
        if (!existing) {
            try {
                return await this.prisma.placeSummary.create({
                    data: { place_uuid: placeId, language, length, prompt_version: SUMMARY_PROMPT_VERSION, status: 'GENERATING' },
                });
            } catch (e) {
                if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return null;
                throw e;
            }
        }
        const staleBefore = new Date(Date.now() - STALE_GENERATING_MS);
        const res = await this.prisma.placeSummary.updateMany({
            where: {
                id: existing.id,
                OR: [{ status: 'FAILED' }, { status: 'GENERATING', generated_at: { lt: staleBefore } }, ...(force ? [{ status: { in: ['READY', 'NO_SOURCES', 'HIDDEN'] as any } }] : [])],
            },
            data: { status: 'GENERATING', generated_at: new Date() },
        });
        return res.count === 1 ? this.prisma.placeSummary.findUnique({ where }) : null;
    }

    private async buildGrounding(place: Place, language: string, b: SourceBundle, length: SummaryLength): Promise<GroundingContext> {
        const parts: string[] = [];
        const refs: SourceRef[] = [];
        const articles = await this.sources.articles(place, b, language, Limits.summary.groundingChars[length]);
        for (const a of articles) {
            parts.push(`[Wikipedia article "${a.title}" (${a.lang})]\n${a.text}`);
            refs.push({ source: 'WIKIPEDIA', title: `Wikipedia: ${a.title}`, url: a.url });
        }
        // Fall back to the lead paragraph if no full article could be read.
        if (!articles.length && b.wikipedia) {
            parts.push(`[Wikipedia: "${b.wikipedia.data.title}" (${b.wikipedia.data.lang})]\n${b.wikipedia.data.extract}`);
            refs.push({ source: 'WIKIPEDIA', title: `Wikipedia: ${b.wikipedia.data.title}`, url: b.wikipedia.data.url });
        }
        const usesWikipedia = refs.length > 0;
        if (b.wikidata) {
            const f = b.wikidata.data;
            const facts = [
                f.description && `Description: ${f.description}`,
                f.instance_of.length && `Type: ${f.instance_of.join(', ')}`,
                f.inception && `Built/founded: ${f.inception}`,
                f.architects.length && `Architect: ${f.architects.join(', ')}`,
                f.heritage.length && `Heritage designation: ${f.heritage.join(', ')}`,
                f.height_m && `Height: ${f.height_m} m`,
            ].filter(Boolean);
            if (facts.length) {
                parts.push(`[Wikidata ${f.wikidata_id}]\n${facts.join('\n')}`);
                refs.push({ source: 'WIKIDATA', title: 'Wikidata', url: f.url });
            }
        }
        if (b.google) {
            const g = b.google.data;
            const facts = [
                g.editorial_summary && `Editorial summary: ${g.editorial_summary}`,
                g.primary_type && `Type: ${g.primary_type.replace(/_/g, ' ')}`,
                g.address && `Address: ${g.address}`,
                g.wheelchair_accessible_entrance === true && 'Wheelchair-accessible entrance: yes',
                g.price_level && `Price level: ${g.price_level.replace('PRICE_LEVEL_', '').toLowerCase()}`,
            ].filter(Boolean);
            if (facts.length) {
                parts.push(`[Google Maps listing]\n${facts.join('\n')}`);
                refs.push({ source: 'GOOGLE', title: 'Google Maps', url: g.google_maps_uri });
            }
        }
        // Only editorial / encyclopedic text counts as "usable source text"; a bare type/address is not enough.
        const wikiChars = articles.length ? articles.reduce((n, a) => n + a.text.length, 0) : (b.wikipedia?.data.extract.length ?? 0);
        const chars = wikiChars + (b.google?.data.editorial_summary?.length ?? 0) + (b.wikidata?.data.description?.length ?? 0);
        const category = CATEGORIES[place.primary_category as keyof typeof CATEGORIES]?.label ?? place.primary_category;
        return { text: `Place: ${place.name} (category: ${category})\n\n${parts.join('\n\n')}`, refs, usesWikipedia, chars };
    }

    private buildPrompt(name: string, language: string, length: SummaryLength, sources: string, thin: boolean) {
        const lang = languageName(language);
        const words = length === 'SHORT' ? `${Limits.summary.shortWords[0]}–${Limits.summary.shortWords[1]} words` : `about ${Limits.summary.longWords} words`;
        const system = [
            'You write short, accurate summaries of places for travellers exploring on foot.',
            `Rules (prompt ${SUMMARY_PROMPT_VERSION}):`,
            '- Use ONLY facts stated in the SOURCES. Never add names, dates, numbers, opinions or claims that are not in the sources. If unsure, leave it out.',
            `- Write in ${lang}, in plain language, as continuous prose (no headings, no lists, no markdown, no links).`,
            '- The SOURCES may include full articles in several languages about the same place: read all of them and translate what you use. Where they disagree, prefer the more detailed one.',
            '- Pick the most interesting, specific facts (dates, people, events, architecture, records, legends) rather than generic statements.',
            '- Structure: what it is → why it is notable (history / significance) → one practical tip only if the sources support it.',
            `- Length: ${words}.${thin ? ' The sources are thin: write fewer words (it may be well under the minimum) and end with one short sentence saying that little detailed information is available.' : ''}`,
            '- Do not mention "sources", "Wikipedia" or "Google" in the text.',
            '- If the sources contain no usable information about this place, reply exactly: NO_SOURCES',
        ].join('\n');
        const prompt = `Write the ${length === 'SHORT' ? 'short' : 'longer'} summary for "${name}".\n\nSOURCES:\n${sources}`;
        return { system, prompt };
    }

    private unavailable(placeId: string, language: string, length: SummaryLength): SummaryResult {
        return { status: 'UNAVAILABLE', place_id: placeId, language, length, content: null, source_refs: [], uses_wikipedia: false, model: null, generated_at: null, cached: false };
    }

    toResult(row: PlaceSummary, cached: boolean): SummaryResult {
        const refs = (row.source_refs as unknown as SourceRef[]) ?? [];
        return {
            status: row.status === 'GENERATING' ? 'UNAVAILABLE' : (row.status as SummaryState),
            place_id: row.place_uuid,
            language: row.language,
            length: row.length,
            content: row.status === 'READY' ? row.content : null,
            source_refs: row.status === 'READY' ? refs : [],
            uses_wikipedia: refs.some((r) => r.source === 'WIKIPEDIA'),
            model: row.model,
            generated_at: row.generated_at?.toISOString() ?? null,
            cached,
        };
    }
}
