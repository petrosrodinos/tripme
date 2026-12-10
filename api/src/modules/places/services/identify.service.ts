import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { z } from 'zod';
import { UsageService } from '@/core/observability/usage.service';
import { UsageMetrics } from '@/core/observability/observability.constants';
import { AiService } from '@/integrations/ai/ai.service';
import { CATEGORIES, SIGHT_CATEGORY_IDS } from '@/shared/config/categories/categories.config';
import { Limits } from '@/shared/config/limits/limits.config';
import { normalizeLanguage } from '@/shared/config/languages/languages.config';
import { angleDiff, coarse, haversineMeters, type LatLng } from '@/shared/utils/geo/geo.utils';
import type { PoiListItem } from '../interfaces/places.interface';
import { NearbyService } from './nearby.service';

const MatchSchema = z.object({
    place_id: z.string().nullable().describe('id of the matching candidate, or null if none matches'),
    confidence: z.number().min(0).max(1),
    reason: z.string().describe('one short sentence explaining the visual evidence'),
});

const OpenSchema = z.object({
    name: z.string().nullable().describe('the specific named place that is the main subject of the photo, or null if it is not a recognisable named place'),
    other_names: z.array(z.string()).max(4).describe('other common names for it, including the local-language name'),
    confidence: z.number().min(0).max(1),
});

const STOP = new Set(['the', 'of', 'de', 'di', 'del', 'della', 'du', 'des', 'la', 'le', 'il', 'and', 'et', 'y', 'e', 'st', 'saint', 'san', 'santa', 'church', 'basilica', 'cathedral']);
const tokens = (n: string) =>
    new Set(
        n
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .split(/[^a-z0-9]+/)
            .filter((t) => t.length > 1 && !STOP.has(t)),
    );
const nameScore = (a: string, b: string) => {
    const x = tokens(a);
    const y = tokens(b);
    if (!x.size || !y.size) return 0;
    let both = 0;
    for (const t of x) if (y.has(t)) both++;
    return both / (x.size + y.size - both);
};

const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];

export interface IdentifyInput {
    image: Buffer;
    mimeType: string;
    location: LatLng;
    heading?: number | null;
    accuracy?: number | null;
    language: string;
}

/**
 * Photo lookup (§3.11). The photo is only held in memory for the single vision call and is never
 * stored or logged. The model may only choose among nearby candidates.
 */
@Injectable()
export class IdentifyService {
    private readonly logger = new Logger(IdentifyService.name);

    constructor(
        private readonly nearby: NearbyService,
        private readonly ai: AiService,
        private readonly usage: UsageService,
    ) {}

    async identify(input: IdentifyInput) {
        if (!ALLOWED_MIME.includes(input.mimeType)) throw new BadRequestException('Unsupported image type');
        if (input.image.length > Limits.identify.maxUploadBytes) throw new BadRequestException('Image too large');
        if (!this.ai.isAvailable()) throw new ServiceUnavailableException({ message: 'Photo lookup is unavailable right now', code: 'AI_UNAVAILABLE' });
        const language = normalizeLanguage(input.language);

        // Step 1: ask openly what the photo shows (as a person would), then confirm it is a real place nearby.
        const recognised = await this.recognise(input, language);
        if (recognised) return recognised;

        // Step 2 (fallback): let the model choose among the nearest candidates.
        let candidates = await this.candidates(input, Limits.identify.innerRadius, language);
        if (candidates.length < Limits.identify.minCandidates) candidates = await this.candidates(input, Limits.identify.outerRadius, language);
        if (!candidates.length) {
            this.usage.increment(UsageMetrics.PHOTO_LOOKUP, 'none');
            return { result: 'none' as const, confidence: 0, reason: 'No known places nearby', place: null, candidates: [] };
        }

        const list = candidates
            .map((c, i) => {
                const facing = input.heading != null ? `, ${Math.round(angleDiff(input.heading, c.bearing))}° from where the camera faces` : '';
                const popularity = c.rating_count ? ` | ${c.rating_count} reviews` : '';
                return `${i + 1}. id=${c.id} | ${c.name} | ${CATEGORIES[c.category as keyof typeof CATEGORIES]?.label ?? c.category}${c.description ? ` | ${c.description}` : ''}${popularity} | ${c.distance_m} m away, bearing ${c.bearing}°${facing}`;
            })
            .join('\n');

        try {
            const { object } = await this.ai.generateObject({
                model: this.ai.models.vision,
                sku: 'photo_identify',
                schema: MatchSchema,
                system:
                    'You identify which nearby place a traveller photographed. Choose ONLY from the candidate list by id, or null if none clearly matches. ' +
                    'Base the decision on what is visible (architecture, signage, landscape) combined with distance and direction. ' +
                    'Candidates the camera faces and that are close are more likely. ' +
                    'If the photo shows a well-known landmark, choose the candidate that IS that landmark (usually the one with many reviews), ' +
                    'not a shop, tour, photo spot, café, museum or detail that is merely named after it or next to it; choose a part (a dome, a statue, a fountain) only when the photo shows just that part. ' +
                    'Be calibrated: use confidence below 0.4 when unsure.',
                prompt: `Location accuracy: ${input.accuracy ? `${Math.round(input.accuracy)} m` : 'unknown'}. Camera heading: ${input.heading != null ? `${Math.round(input.heading)}°` : 'unknown'}.\nCandidates:\n${list}`,
                image: { data: input.image, mediaType: input.mimeType },
                maxOutputTokens: 300,
                timeoutMs: 20000,
            });
            const match = candidates.find((c) => c.id === object.place_id) ?? null;
            const confidence = match ? object.confidence : 0;
            const band = confidence >= 0.75 ? 'high' : confidence >= 0.4 ? 'medium' : 'none';
            this.usage.increment(UsageMetrics.PHOTO_LOOKUP, band);
            this.logger.log(`identify area=${coarse(input.location)} candidates=${candidates.length} band=${band}`);
            const alternatives = this.alternatives(candidates, match, input.heading);
            return {
                result: band === 'high' ? ('match' as const) : band === 'medium' ? ('possible' as const) : ('none' as const),
                confidence,
                reason: object.reason,
                place: band === 'none' ? null : match,
                candidates: band === 'medium' ? alternatives : [],
            };
        } catch (e) {
            this.usage.increment(UsageMetrics.PHOTO_LOOKUP, 'error');
            throw e;
        }
    }

    /**
     * Open recognition: the model names the landmark from the image and the rough area (coordinates rounded
     * to ~1 km). The answer is only used when it matches a real place within the outer radius, so nothing is invented.
     */
    private async recognise(input: IdentifyInput, language: string) {
        let named: z.infer<typeof OpenSchema>;
        try {
            const { object } = await this.ai.generateObject({
                model: this.ai.models.vision,
                sku: 'photo_identify',
                schema: OpenSchema,
                system:
                    'You recognise places in travellers’ photos. Name the specific landmark, building, monument, bridge, square or museum that is the main subject. ' +
                    'Use the approximate location to tell similar-looking places apart. If the photo does not show a recognisable named place, return null. Be calibrated.',
                prompt: `The photo was taken near ${coarse(input.location)} (latitude,longitude, rounded).`,
                image: { data: input.image, mediaType: input.mimeType },
                maxOutputTokens: 200,
                timeoutMs: 20000,
            });
            named = object;
        } catch (e) {
            this.logger.warn(`Open recognition failed: ${(e as Error).message}`);
            return null;
        }
        if (!named.name || named.confidence < 0.6) return null;

        const res = await this.nearby.nearby({ center: input.location, radiusM: Limits.identify.outerRadius, categories: SIGHT_CATEGORY_IDS, sort: 'nearest', language, limit: 60, prewarm: false });
        const names = [named.name, ...named.other_names];
        const scored = this.collapseDuplicates(res.data)
            .map((c) => ({ c, score: Math.max(...names.map((n) => nameScore(n, c.name))) }))
            .filter((x) => x.score >= 0.5)
            .sort((a, b) => b.score - a.score || (b.c.rating_count ?? 0) - (a.c.rating_count ?? 0));
        const best = scored[0];
        if (!best) {
            this.logger.log(`identify area=${coarse(input.location)} open=unmatched`);
            return null;
        }
        const confidence = Math.min(0.99, named.confidence * (best.score >= 0.8 ? 1 : 0.9));
        const band = confidence >= 0.75 ? 'high' : 'medium';
        this.usage.increment(UsageMetrics.PHOTO_LOOKUP, band);
        this.logger.log(`identify area=${coarse(input.location)} open=matched band=${band}`);
        return {
            result: band === 'high' ? ('match' as const) : ('possible' as const),
            confidence,
            reason: `Looks like ${named.name}.`,
            place: best.c,
            candidates: band === 'medium' ? [best.c, ...scored.slice(1, 3).map((x) => x.c)] : [],
        };
    }

    private async candidates(input: IdentifyInput, radius: number, language: string): Promise<PoiListItem[]> {
        const res = await this.nearby.nearby({ center: input.location, radiusM: radius, categories: SIGHT_CATEGORY_IDS, sort: 'nearest', language, limit: 60, prewarm: false });
        return this.collapseDuplicates(res.data)
            .map((c) => ({ c, s: c.distance_m / radius + (input.heading != null ? angleDiff(input.heading, c.bearing) / 180 : 0) - c.notability * 0.05 }))
            .sort((a, b) => a.s - b.s)
            .slice(0, Limits.identify.maxCandidates)
            .map((x) => x.c);
    }

    /** Google sometimes lists one landmark several times; keep the best-known listing per name within 250 m. */
    private collapseDuplicates(items: PoiListItem[]) {
        const key = (n: string) =>
            n
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, ' ')
                .trim();
        const byFame = [...items].sort((a, b) => (b.rating_count ?? 0) - (a.rating_count ?? 0) || b.notability - a.notability);
        const kept: PoiListItem[] = [];
        for (const c of byFame) {
            if (kept.some((k) => key(k.name) === key(c.name) && haversineMeters(k, c) < 250)) continue;
            kept.push(c);
        }
        return kept;
    }

    private alternatives(candidates: PoiListItem[], match: PoiListItem | null, heading?: number | null) {
        const ranked = [...candidates].sort(
            (a, b) => a.distance_m + (heading != null ? angleDiff(heading, a.bearing) * 3 : 0) - (b.distance_m + (heading != null ? angleDiff(heading, b.bearing) * 3 : 0)),
        );
        const out = match ? [match, ...ranked.filter((c) => c.id !== match.id)] : ranked;
        return out.slice(0, 3);
    }
}
