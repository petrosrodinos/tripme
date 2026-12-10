import { Injectable } from '@nestjs/common';
import { IntegrationCallService } from '@/core/observability/integration-call.service';
import { Integrations } from '@/core/observability/observability.constants';
import { WIKIMEDIA_USER_AGENT } from '@/integrations/wikimedia/config/wikimedia.config';
import type { LatLng } from '@/shared/utils/geo/geo.utils';
import { fetchJson } from '@/shared/utils/http/http.utils';

export interface Locality {
    city: string | null;
    country: string | null;
    country_code: string | null;
}

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/reverse';

/**
 * Reverse geocoding of public place coordinates to city / country (OpenStreetMap Nominatim, ODbL).
 * Called at most once per place (results are stored on the place) and serialised to ≤ 1 request/s
 * per the Nominatim usage policy. Never receives user locations.
 */
@Injectable()
export class GeocodingAdapter {
    private queue: Promise<unknown> = Promise.resolve();

    constructor(private readonly calls: IntegrationCallService) {}

    locality(point: LatLng, language = 'en'): Promise<Locality> {
        const run = async () => {
            const qs = new URLSearchParams({ format: 'jsonv2', lat: point.lat.toFixed(5), lon: point.lng.toFixed(5), zoom: '10', addressdetails: '1', 'accept-language': language });
            const data = await this.calls.track(
                Integrations.GEOCODING,
                'reverse',
                (signal) => fetchJson<any>(`${NOMINATIM_URL}?${qs}`, { signal, headers: { 'User-Agent': WIKIMEDIA_USER_AGENT, Accept: 'application/json' } }),
                { timeoutMs: 6000, retries: 1 },
            );
            const a = data?.address ?? {};
            return {
                city: a.city ?? a.town ?? a.village ?? a.municipality ?? a.county ?? a.state ?? null,
                country: a.country ?? null,
                country_code: a.country_code ? String(a.country_code).toUpperCase().slice(0, 2) : null,
            };
        };
        const p = this.queue.then(run, run);
        // Keep ≥ 1.1 s between requests.
        this.queue = p.then(
            () => new Promise((r) => setTimeout(r, 1100)),
            () => new Promise((r) => setTimeout(r, 1100)),
        );
        return p;
    }
}
