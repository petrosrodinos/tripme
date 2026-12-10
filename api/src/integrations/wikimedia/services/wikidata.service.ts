import { Injectable } from '@nestjs/common';
import { IntegrationCallService } from '@/core/observability/integration-call.service';
import { Integrations } from '@/core/observability/observability.constants';
import { fetchJson } from '@/shared/utils/http/http.utils';
import { WIKIDATA_API, WIKIMEDIA_HEADERS, WikidataProps } from '../config/wikimedia.config';
import type { WikidataFacts } from '../interfaces/wikimedia.interfaces';

const itemIds = (claims: any[] | undefined): string[] => (claims ?? []).map((c) => c?.mainsnak?.datavalue?.value?.id).filter(Boolean);

function formatInception(claims: any[] | undefined): string | undefined {
    const v = claims?.[0]?.mainsnak?.datavalue?.value;
    if (!v?.time) return undefined;
    const match = /^([+-])(\d+)-/.exec(v.time);
    if (!match) return undefined;
    const year = parseInt(match[2], 10);
    const bc = match[1] === '-';
    const precision = v.precision ?? 9;
    if (precision <= 7) {
        // century (7) or coarser
        const century = Math.ceil(year / 100);
        const suffix = century % 10 === 1 && century !== 11 ? 'st' : century % 10 === 2 && century !== 12 ? 'nd' : century % 10 === 3 && century !== 13 ? 'rd' : 'th';
        return `${century}${suffix} century${bc ? ' BC' : ''}`;
    }
    if (precision === 8) return `${Math.floor(year / 10) * 10}s${bc ? ' BC' : ''}`;
    return `${year}${bc ? ' BC' : ''}`;
}

function quantityMeters(claims: any[] | undefined): number | undefined {
    const v = claims?.[0]?.mainsnak?.datavalue?.value;
    if (!v?.amount) return undefined;
    const amount = parseFloat(v.amount);
    // Q11573 = metre; Q3710 = foot
    if (typeof v.unit === 'string' && v.unit.endsWith('Q3710')) return Math.round(amount * 0.3048 * 10) / 10;
    return Number.isFinite(amount) ? amount : undefined;
}

@Injectable()
export class WikidataService {
    constructor(private readonly calls: IntegrationCallService) {}

    private async getEntities(ids: string[], props: string, languages: string[]) {
        if (!ids.length) return {};
        const params = new URLSearchParams({
            action: 'wbgetentities',
            format: 'json',
            ids: ids.slice(0, 50).join('|'),
            props,
            languages: [...new Set(languages)].join('|'),
            languagefallback: '1',
            maxlag: '5',
            origin: '*',
        });
        const data = await this.calls.track(Integrations.WIKIDATA, 'wbgetentities', (signal) => fetchJson(`${WIKIDATA_API}?${params}`, { headers: WIKIMEDIA_HEADERS, signal }), { timeoutMs: 6000 });
        return (data?.entities ?? {}) as Record<string, any>;
    }

    private pickLabel(entity: any, lang: string): string | undefined {
        return entity?.labels?.[lang]?.value ?? entity?.labels?.en?.value ?? (Object.values(entity?.labels ?? {})[0] as any)?.value;
    }

    /** Structured facts for an item, with item-valued claims resolved to labels in `lang`. */
    async facts(wikidataId: string, lang: string): Promise<WikidataFacts | null> {
        if (!/^Q\d+$/.test(wikidataId)) return null;
        const entities = await this.getEntities([wikidataId], 'claims|sitelinks|labels|descriptions', [lang, 'en']);
        const e = entities[wikidataId];
        if (!e || e.missing !== undefined) return null;
        const claims = e.claims ?? {};
        const architectIds = itemIds(claims[WikidataProps.ARCHITECT]).slice(0, 3);
        const heritageIds = itemIds(claims[WikidataProps.HERITAGE]).slice(0, 3);
        const instanceIds = itemIds(claims[WikidataProps.INSTANCE_OF]).slice(0, 5);
        const labels = await this.getEntities([...new Set([...architectIds, ...heritageIds, ...instanceIds])], 'labels', [lang, 'en']);
        const coord = claims[WikidataProps.COORDINATES]?.[0]?.mainsnak?.datavalue?.value;
        const titles: Record<string, string> = {};
        for (const [site, link] of Object.entries<any>(e.sitelinks ?? {})) {
            const m = /^([a-z]{2,3})wiki$/.exec(site);
            if (m) titles[m[1]] = link.title;
        }
        return {
            wikidata_id: wikidataId,
            label: this.pickLabel(e, lang),
            description: e.descriptions?.[lang]?.value ?? e.descriptions?.en?.value,
            inception: formatInception(claims[WikidataProps.INCEPTION]),
            architects: architectIds.map((id) => this.pickLabel(labels[id], lang)).filter(Boolean) as string[],
            heritage: heritageIds.map((id) => this.pickLabel(labels[id], lang)).filter(Boolean) as string[],
            height_m: quantityMeters(claims[WikidataProps.HEIGHT]),
            official_website: claims[WikidataProps.WEBSITE]?.[0]?.mainsnak?.datavalue?.value,
            instance_of: instanceIds.map((id) => this.pickLabel(labels[id], lang)).filter(Boolean) as string[],
            instance_of_ids: instanceIds,
            sitelinks_count: Object.keys(e.sitelinks ?? {}).length,
            wikipedia_titles: titles,
            location: coord ? { lat: coord.latitude, lng: coord.longitude } : undefined,
            url: `https://www.wikidata.org/wiki/${wikidataId}`,
        };
    }
}
