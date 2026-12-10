import { Injectable, Logger } from '@nestjs/common';
import { Prisma, type Place, type PlaceSource, type PlaceSourceSnapshot } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { GooglePlacesService } from '@/integrations/google/places/google-places.service';
import type { GooglePlace } from '@/integrations/google/interfaces/google.interfaces';
import { PlacesFieldMasks } from '@/integrations/google/config/google.config';
import { WikipediaService } from '@/integrations/wikimedia/services/wikipedia.service';
import { WikidataService } from '@/integrations/wikimedia/services/wikidata.service';
import type { WikidataFacts, WikiSummary } from '@/integrations/wikimedia/interfaces/wikimedia.interfaces';
import { COUNTRY_WIKI_LANG, SUPPORTED_WIKI_LANGS } from '@/integrations/wikimedia/config/wikimedia.config';
import { Limits } from '@/shared/config/limits/limits.config';
import { CacheService } from '@/shared/services/cache/cache.service';
import { haversineMeters } from '@/shared/utils/geo/geo.utils';
import { nameSimilarity } from '@/shared/utils/text/text-similarity.utils';
import { hoursCacheKey, type CachedHours } from './place-store.service';
import { NearbyService } from './nearby.service';

export interface SourceBundle {
    google: { data: GooglePlace; fetched_at: Date } | null;
    wikipedia: { data: WikiSummary; fetched_at: Date } | null;
    wikidata: { data: WikidataFacts; fetched_at: Date } | null;
    /** Sources that failed to refresh; stale data (if any) is used instead. */
    failed: PlaceSource[];
}

/** Full article text from one Wikipedia language edition, used as AI grounding. */
export interface WikiArticle {
    lang: string;
    title: string;
    url: string;
    text: string;
}

const NO_MATCH = { none: true };

/**
 * Keeps per-source snapshots (Google details, Wikipedia extract, Wikidata facts) fresh, with
 * provenance, and links Google-only places to Wikipedia when a nearby article matches (§4.1, §6.3).
 */
@Injectable()
export class PlaceSourcesService {
    private readonly logger = new Logger(PlaceSourcesService.name);
    private readonly inflight = new Map<string, Promise<SourceBundle>>();

    constructor(
        private readonly prisma: PrismaService,
        private readonly google: GooglePlacesService,
        private readonly wikipedia: WikipediaService,
        private readonly wikidata: WikidataService,
        private readonly nearby: NearbyService,
        private readonly cache: CacheService,
    ) {}

    /** Ensures fresh snapshots for a place in a language (deduplicated across concurrent callers). */
    ensure(place: Place, language: string, opts: { skipGoogle?: boolean } = {}): Promise<SourceBundle> {
        const key = `${place.id}:${language}:${opts.skipGoogle ? 'ng' : 'g'}`;
        const existing = this.inflight.get(key);
        if (existing) return existing;
        const p = this.load(place, language, opts).finally(() => this.inflight.delete(key));
        this.inflight.set(key, p);
        return p;
    }

    private async load(place: Place, language: string, opts: { skipGoogle?: boolean }): Promise<SourceBundle> {
        const snapshots = await this.prisma.placeSourceSnapshot.findMany({ where: { place_uuid: place.id } });
        const find = (source: PlaceSource, lang: string) => snapshots.find((s) => s.source === source && s.language === lang);
        const fresh = (s?: PlaceSourceSnapshot) => !!s && s.expires_at > new Date();
        const failed: PlaceSource[] = [];

        // Google details (≤24 h).
        const googleTask = (async () => {
            if (!place.google_place_id || opts.skipGoogle) {
                const snap = find('GOOGLE_PLACES', language);
                return snap && fresh(snap) ? { data: snap.payload as unknown as GooglePlace, fetched_at: snap.fetched_at } : null;
            }
            const snap = find('GOOGLE_PLACES', language);
            if (fresh(snap)) return { data: snap!.payload as unknown as GooglePlace, fetched_at: snap!.fetched_at };
            try {
                const g = await this.google.details(place.google_place_id, language);
                if (!g) return null;
                await this.saveSnapshot(place.id, 'GOOGLE_PLACES', language, g.google_place_id, g.google_maps_uri, g, Limits.google.detailsTtlMs);
                await this.cache.set<CachedHours>(hoursCacheKey(g.google_place_id), { hours: g.hours ?? null, utc_offset_minutes: g.utc_offset_minutes ?? null }, Limits.google.detailsTtlMs);
                await this.prisma.place.update({
                    where: { id: place.id },
                    data: {
                        lat: g.location.lat ?? place.lat,
                        lng: g.location.lng ?? place.lng,
                        rating: g.rating ?? null,
                        rating_count: g.rating_count ?? null,
                        thumbnail_ref: g.photos?.[0]?.name?.split('/photos/')[1] ?? place.thumbnail_ref,
                        google_cached_until: new Date(Date.now() + Limits.google.detailsTtlMs),
                    },
                });
                return { data: g, fetched_at: new Date() };
            } catch (e) {
                failed.push('GOOGLE_PLACES');
                this.logger.warn(`Google details failed for ${place.id}: ${(e as Error).message}`);
                return snap ? { data: snap.payload as unknown as GooglePlace, fetched_at: snap.fetched_at } : null;
            }
        })();

        // Wikidata facts (≤7 days); also used to resolve the article title in the user's language.
        const wikiTask = (async () => {
            let wikidataId = place.wikidata_id;
            let wikiTitle = place.wikipedia_title;
            let wikiLang = place.wikipedia_lang ?? 'en';

            if (!wikidataId && !wikiTitle) {
                const linked = await this.tryLinkWikipedia(place).catch(() => null);
                if (linked) ({ wikidataId, wikiTitle, wikiLang } = linked);
            }

            let facts: SourceBundle['wikidata'] = null;
            if (wikidataId) {
                const snap = find('WIKIDATA', language);
                if (fresh(snap)) facts = { data: snap!.payload as unknown as WikidataFacts, fetched_at: snap!.fetched_at };
                else {
                    try {
                        const f = await this.wikidata.facts(wikidataId, language);
                        if (f) {
                            await this.saveSnapshot(place.id, 'WIKIDATA', language, wikidataId, f.url, f, Limits.wikimedia.ttlMs);
                            facts = { data: f, fetched_at: new Date() };
                        }
                    } catch {
                        failed.push('WIKIDATA');
                        if (snap) facts = { data: snap.payload as unknown as WikidataFacts, fetched_at: snap.fetched_at };
                    }
                }
            }

            // Wikipedia summary in the user's language, falling back to English, then the stored article language.
            let summary: SourceBundle['wikipedia'] = null;
            const snap = find('WIKIPEDIA', language);
            if (fresh(snap)) {
                summary = (snap!.payload as any)?.none ? null : { data: snap!.payload as unknown as WikiSummary, fetched_at: snap!.fetched_at };
            } else if (wikiTitle || facts?.data.wikipedia_titles) {
                const titles = facts?.data.wikipedia_titles ?? {};
                const attempts: [string, string][] = [];
                const wanted = SUPPORTED_WIKI_LANGS.includes(language) ? language : 'en';
                if (titles[wanted]) attempts.push([wanted, titles[wanted]]);
                if (wikiTitle && wikiLang === wanted) attempts.push([wikiLang, wikiTitle]);
                if (titles.en) attempts.push(['en', titles.en]);
                if (wikiTitle) attempts.push([wikiLang, wikiTitle]);
                try {
                    for (const [lang, title] of attempts) {
                        const s = await this.wikipedia.summary(title, lang);
                        if (s) {
                            summary = { data: s, fetched_at: new Date() };
                            break;
                        }
                    }
                    await this.saveSnapshot(place.id, 'WIKIPEDIA', language, summary?.data.title ?? wikiTitle ?? '', summary?.data.url, summary?.data ?? NO_MATCH, Limits.wikimedia.ttlMs);
                } catch {
                    failed.push('WIKIPEDIA');
                    if (snap && !(snap.payload as any)?.none) summary = { data: snap.payload as unknown as WikiSummary, fetched_at: snap.fetched_at };
                }
            }
            return { facts, summary };
        })();

        const [google, wiki] = await Promise.all([googleTask, wikiTask]);
        return { google, wikipedia: wiki.summary, wikidata: wiki.facts, failed };
    }

    /**
     * For a Google-only place, looks for a nearby Wikipedia article with a matching name. The result
     * (match or none) is stored so it isn't recomputed on every open.
     */
    private async tryLinkWikipedia(place: Place) {
        const marker = await this.prisma.placeSourceSnapshot.findUnique({
            where: { place_uuid_source_language: { place_uuid: place.id, source: 'WIKIPEDIA', language: 'link' } },
        });
        if (marker && marker.expires_at > new Date()) return null;
        const results = await this.nearby.wikiAround({ lat: place.lat, lng: place.lng }, 500, 'en');
        let best: { r: (typeof results)[number]; sim: number } | null = null;
        for (const r of results) {
            if (haversineMeters(r.location, { lat: place.lat, lng: place.lng }) > 300) continue;
            const sim = nameSimilarity(place.name, r.title);
            if (sim >= 0.8 && (!best || sim > best.sim)) best = { r, sim };
        }
        await this.saveSnapshot(place.id, 'WIKIPEDIA', 'link', best?.r.title ?? '', undefined, best ? { title: best.r.title } : NO_MATCH, Limits.wikimedia.ttlMs);
        if (!best) return null;
        const taken = best.r.wikidata_id ? await this.prisma.place.findUnique({ where: { wikidata_id: best.r.wikidata_id } }) : null;
        if (taken && taken.id !== place.id) return null;
        await this.prisma.place.update({
            where: { id: place.id },
            data: {
                wikipedia_title: best.r.title,
                wikipedia_lang: best.r.lang,
                wikidata_id: best.r.wikidata_id ?? undefined,
                thumbnail_url: place.thumbnail_url ?? best.r.thumbnail_url,
                source_flags: { set: [...new Set([...place.source_flags, 'WIKIPEDIA' as PlaceSource, ...(best.r.wikidata_id ? ['WIKIDATA' as PlaceSource] : [])])] },
                notability_score: place.notability_score + 2,
            },
        });
        return { wikidataId: best.r.wikidata_id ?? null, wikiTitle: best.r.title, wikiLang: best.r.lang };
    }

    /**
     * Full article texts for AI grounding: the user's language first, then the other language editions
     * (English, the place's local language, other supported languages) richest first, until `budgetChars`.
     * A popular local landmark often has a short English article and a much longer local one.
     */
    async articles(place: Place, bundle: SourceBundle, language: string, budgetChars: number): Promise<WikiArticle[]> {
        const titles: Record<string, string> = { ...(bundle.wikidata?.data.wikipedia_titles ?? {}) };
        if (bundle.wikipedia) titles[bundle.wikipedia.data.lang] ??= bundle.wikipedia.data.title;
        if (place.wikipedia_title && place.wikipedia_lang) titles[place.wikipedia_lang] ??= place.wikipedia_title;

        const localLang = place.country_code ? COUNTRY_WIKI_LANG[place.country_code.toUpperCase()] : undefined;
        const langs = [...new Set([language, 'en', localLang, place.wikipedia_lang, ...SUPPORTED_WIKI_LANGS])].filter((l): l is string => !!l && !!titles[l]);
        if (!langs.length) return [];

        const fetched = await Promise.all(
            langs.map(async (lang): Promise<WikiArticle | null> => {
                const title = titles[lang];
                const text = await this.cache
                    .wrap<string | null>(`w:article:${lang}:${title}`, Limits.wikimedia.ttlMs, () => this.wikipedia.extract(title, lang, Limits.wikimedia.articleMaxChars))
                    .catch((e) => {
                        this.logger.warn(`Wikipedia article ${lang}:${title} failed: ${(e as Error).message}`);
                        return null;
                    });
                return text ? { lang, title, url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`, text } : null;
            }),
        );
        const found = fetched.filter((a): a is WikiArticle => !!a);
        const own = found.find((a) => a.lang === language);
        const ordered = [...(own ? [own] : []), ...found.filter((a) => a !== own).sort((a, b) => b.text.length - a.text.length)];

        const out: WikiArticle[] = [];
        let used = 0;
        for (const a of ordered) {
            if (out.length >= Limits.wikimedia.maxArticles || used >= budgetChars) break;
            // Skip editions that add little next to what we already have.
            if (out.length && a.text.length < 400) continue;
            const text = a.text.length > budgetChars - used ? a.text.slice(0, budgetChars - used) : a.text;
            out.push({ ...a, text });
            used += text.length;
        }
        return out;
    }

    /** Opening hours for a set of places (cache → snapshot → hours-only Place Details). */
    async hoursFor(places: Pick<Place, 'id' | 'google_place_id'>[], language = 'en'): Promise<Map<string, CachedHours>> {
        const out = new Map<string, CachedHours>();
        await Promise.all(
            places.map(async (p) => {
                if (!p.google_place_id) return;
                const cached = await this.cache.get<CachedHours>(hoursCacheKey(p.google_place_id));
                if (cached) return void out.set(p.id, cached);
                const snap = await this.prisma.placeSourceSnapshot.findFirst({
                    where: { place_uuid: p.id, source: 'GOOGLE_PLACES', expires_at: { gt: new Date() } },
                });
                if (snap) {
                    const g = snap.payload as unknown as GooglePlace;
                    const v = { hours: g.hours ?? null, utc_offset_minutes: g.utc_offset_minutes ?? null };
                    await this.cache.set(hoursCacheKey(p.google_place_id), v, Limits.google.detailsTtlMs);
                    return void out.set(p.id, v);
                }
                try {
                    const g = await this.google.details(p.google_place_id, language, PlacesFieldMasks.hours);
                    const v = { hours: g?.hours ?? null, utc_offset_minutes: g?.utc_offset_minutes ?? null };
                    await this.cache.set(hoursCacheKey(p.google_place_id), v, Limits.google.detailsTtlMs);
                    out.set(p.id, v);
                } catch (e) {
                    this.logger.warn(`Hours lookup failed for ${p.id}: ${(e as Error).message}`);
                }
            }),
        );
        return out;
    }

    private async saveSnapshot(placeId: string, source: PlaceSource, language: string, sourceId: string, url: string | undefined, payload: unknown, ttlMs: number) {
        const data = {
            source_id: sourceId,
            source_url: url ?? null,
            payload: payload as Prisma.InputJsonValue,
            fetched_at: new Date(),
            expires_at: new Date(Date.now() + ttlMs),
        };
        await this.prisma.placeSourceSnapshot.upsert({
            where: { place_uuid_source_language: { place_uuid: placeId, source, language } },
            create: { place_uuid: placeId, source, language, ...data },
            update: data,
        });
    }
}
