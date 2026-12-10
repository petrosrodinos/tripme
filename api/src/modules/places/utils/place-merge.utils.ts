import type { PlaceCategory } from 'generated/prisma';
import type { GooglePlace } from '@/integrations/google/interfaces/google.interfaces';
import type { WikiGeoResult } from '@/integrations/wikimedia/interfaces/wikimedia.interfaces';
import { CATEGORIES, categoryFromGoogleTypes, categoryFromText } from '@/shared/config/categories/categories.config';
import { haversineMeters } from '@/shared/utils/geo/geo.utils';
import { nameSimilarity } from '@/shared/utils/text/text-similarity.utils';
import type { PoiCandidate } from '../interfaces/places.interface';

export const MATCH_NAME_THRESHOLD = 0.8;
export const MATCH_DISTANCE_M = 150;
export const MATCH_DISTANCE_LARGE_M = 300;

const isLarge = (c: PlaceCategory) => c !== 'OTHER' && CATEGORIES[c].largeSite;

export interface KnownLink {
    google_place_id: string;
    wikidata_id?: string | null;
    wikipedia_key?: string | null; // `${lang}:${title}`
}

/**
 * Matches Wikipedia articles to Google places (spec §4.1):
 * 1. a stored match (from an earlier merge) wins;
 * 2. name similarity ≥ 0.8 within 150 m (300 m for large sites);
 * 3. a single Google result within 50 m whose name is reasonably close.
 */
export function mergeSources(google: GooglePlace[], wiki: WikiGeoResult[], known: KnownLink[] = []): PoiCandidate[] {
    const byGoogleId = new Map<string, PoiCandidate>();
    for (const g of google) {
        if (!g.google_place_id || byGoogleId.has(g.google_place_id)) continue;
        if (g.business_status && g.business_status !== 'OPERATIONAL') continue;
        byGoogleId.set(g.google_place_id, {
            name: g.name,
            location: g.location,
            category: categoryFromGoogleTypes(g.primary_type, g.types),
            google: g,
        });
    }
    const googleList = [...byGoogleId.values()];
    const knownByWiki = new Map<string, string>();
    for (const k of known) {
        if (k.wikidata_id) knownByWiki.set(`wd:${k.wikidata_id}`, k.google_place_id);
        if (k.wikipedia_key) knownByWiki.set(`wp:${k.wikipedia_key}`, k.google_place_id);
    }

    const wikiOnly: PoiCandidate[] = [];
    const seenWiki = new Set<string>();
    for (const w of wiki) {
        const wikiKey = w.wikidata_id ?? `${w.lang}:${w.title}`;
        if (seenWiki.has(wikiKey)) continue;
        seenWiki.add(wikiKey);
        const textCategory = categoryFromText(w.description, w.title);

        // 1. Stored match
        const storedGid = (w.wikidata_id && knownByWiki.get(`wd:${w.wikidata_id}`)) || knownByWiki.get(`wp:${w.lang}:${w.title}`);
        let match: PoiCandidate | undefined = storedGid ? byGoogleId.get(storedGid) : undefined;

        // 2. Fuzzy name + distance
        if (!match) {
            let best: { c: PoiCandidate; sim: number } | null = null;
            for (const c of googleList) {
                if (c.wiki) continue;
                const d = haversineMeters(c.location, w.location);
                const limit = isLarge(c.category) || (textCategory && isLarge(textCategory)) ? MATCH_DISTANCE_LARGE_M : MATCH_DISTANCE_M;
                if (d > limit) continue;
                const sim = nameSimilarity(c.name, w.title);
                if (sim >= MATCH_NAME_THRESHOLD && (!best || sim > best.sim)) best = { c, sim };
            }
            match = best?.c;
        }

        // 3. Single close Google result
        if (!match) {
            const close = googleList.filter((c) => !c.wiki && haversineMeters(c.location, w.location) <= 50);
            if (close.length === 1 && nameSimilarity(close[0].name, w.title) >= 0.6) match = close[0];
        }

        if (match) {
            match.wiki = w;
            if (match.category === 'OTHER' && textCategory) match.category = textCategory;
            continue;
        }
        if (textCategory) {
            wikiOnly.push({ name: w.title, location: w.location, category: textCategory, wiki: w });
        }
    }
    return [...googleList, ...wikiOnly].filter((c) => c.category !== 'OTHER');
}

/** Notability: has a Wikipedia article, number of Google ratings, rating (§3.3). */
export function notabilityScore(c: { hasWikipedia: boolean; hasWikidata: boolean; rating?: number | null; ratingCount?: number | null }): number {
    let s = 0;
    if (c.hasWikipedia) s += 2;
    if (c.hasWikidata) s += 0.5;
    if (c.ratingCount) s += Math.log10(1 + c.ratingCount) * 0.8;
    if (c.rating) s += (c.rating - 3.5) * 0.6;
    return Math.round(s * 100) / 100;
}
