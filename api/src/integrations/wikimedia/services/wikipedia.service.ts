import { Injectable } from '@nestjs/common';
import { IntegrationCallService } from '@/core/observability/integration-call.service';
import { Integrations } from '@/core/observability/observability.constants';
import { fetchJson, HttpError } from '@/shared/utils/http/http.utils';
import type { LatLng } from '@/shared/utils/geo/geo.utils';
import { WIKIMEDIA_HEADERS, wikipediaApi, wikipediaRest } from '../config/wikimedia.config';
import type { WikiGeoResult, WikiSummary } from '../interfaces/wikimedia.interfaces';

@Injectable()
export class WikipediaService {
    constructor(private readonly calls: IntegrationCallService) {}

    /** Articles with coordinates around a point (`list=geosearch` as a generator, one request). */
    async geosearch(center: LatLng, radiusM: number, lang: string, limit = 50): Promise<WikiGeoResult[]> {
        const params = new URLSearchParams({
            action: 'query',
            format: 'json',
            formatversion: '2',
            generator: 'geosearch',
            ggscoord: `${center.lat}|${center.lng}`,
            ggsradius: String(Math.min(10000, Math.max(10, Math.round(radiusM)))),
            ggslimit: String(Math.min(500, limit)),
            ggsnamespace: '0',
            prop: 'coordinates|pageprops|pageimages|description',
            ppprop: 'wikibase_item',
            piprop: 'thumbnail',
            pithumbsize: '200',
            colimit: 'max',
            maxlag: '5',
            origin: '*',
        });
        const data = await this.calls.track(Integrations.WIKIPEDIA, 'geosearch', (signal) => fetchJson(`${wikipediaApi(lang)}?${params}`, { headers: WIKIMEDIA_HEADERS, signal }), { timeoutMs: 6000 });
        const pages: any[] = data?.query?.pages ?? [];
        return pages
            .filter((p) => p.coordinates?.[0])
            .map((p) => ({
                title: p.title,
                lang,
                page_id: p.pageid,
                location: { lat: p.coordinates[0].lat, lng: p.coordinates[0].lon },
                description: p.description,
                wikidata_id: p.pageprops?.wikibase_item,
                thumbnail_url: p.thumbnail?.source,
            }));
    }

    /** Article summary (REST `page/summary`). Returns null when the article does not exist. */
    async summary(title: string, lang: string): Promise<WikiSummary | null> {
        try {
            const data = await this.calls.track(
                Integrations.WIKIPEDIA,
                'page_summary',
                (signal) => fetchJson(`${wikipediaRest(lang)}/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}?redirect=true`, { headers: WIKIMEDIA_HEADERS, signal }),
                { timeoutMs: 6000 },
            );
            if (!data || data.type === 'disambiguation' || !data.extract) return null;
            return {
                title: data.title,
                lang,
                extract: data.extract,
                description: data.description,
                url: data.content_urls?.desktop?.page ?? `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title)}`,
                thumbnail_url: data.thumbnail?.source,
                image_url: data.originalimage?.source,
                wikidata_id: data.wikibase_item,
                location: data.coordinates ? { lat: data.coordinates.lat, lng: data.coordinates.lon } : undefined,
            };
        } catch (e) {
            if (e instanceof HttpError && e.status === 404) return null;
            throw e;
        }
    }

    /**
     * Full plain-text article (all sections), with reference / link sections removed, cut to `maxChars`.
     * TextExtracts only accepts `exchars` ≤ 1200, so the whole page is fetched and trimmed here.
     */
    async extract(title: string, lang: string, maxChars = 8000): Promise<string | null> {
        const params = new URLSearchParams({
            action: 'query',
            format: 'json',
            formatversion: '2',
            prop: 'extracts',
            explaintext: '1',
            exsectionformat: 'wiki',
            titles: title,
            redirects: '1',
            maxlag: '5',
            origin: '*',
        });
        const data = await this.calls.track(Integrations.WIKIPEDIA, 'extract', (signal) => fetchJson(`${wikipediaApi(lang)}?${params}`, { headers: WIKIMEDIA_HEADERS, signal }), { timeoutMs: 8000 });
        const page = data?.query?.pages?.[0];
        if (!page || page.missing || !page.extract) return null;
        return cleanArticleText(page.extract, maxChars) || null;
    }
}

/** Drops trailing non-content sections (references, see also, external links…) and collapses whitespace. */
export function cleanArticleText(text: string, maxChars: number): string {
    const sections = text.split(/\n(?==+ )/);
    const kept: string[] = [];
    for (const section of sections) {
        const heading = section.match(/^=+\s*(.+?)\s*=+/)?.[1];
        if (heading && NON_CONTENT_SECTIONS.test(heading)) continue;
        const body = section.replace(/^(=+)\s*(.+?)\s*=+\s*$/m, (_m, _eq, h) => `## ${h}`).trim();
        if (heading && !body.replace(/^## .*$/m, '').trim()) continue;
        kept.push(body);
    }
    const out = kept
        .join('\n\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    if (out.length <= maxChars) return out;
    const cut = out.slice(0, maxChars);
    const lastStop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('.\n'));
    return (lastStop > maxChars * 0.7 ? cut.slice(0, lastStop + 1) : cut).trim();
}

const NON_CONTENT_SECTIONS =
    /^(references|notes|see also|external links|further reading|bibliography|sources|citations|footnotes|gallery|παραπομπές|σημειώσεις|βιβλιογραφία|εξωτερικοί σύνδεσμοι|δείτε επίσης|πηγές|referencias|notas|véase también|enlaces externos|bibliografía|références|notes et références|voir aussi|liens externes|bibliographie|einzelnachweise|anmerkungen|literatur|weblinks|siehe auch|note|bibliografia|voci correlate|altri progetti|collegamenti esterni)$/i;
