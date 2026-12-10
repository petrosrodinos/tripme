import { Injectable } from '@nestjs/common';
import { IntegrationCallService } from '@/core/observability/integration-call.service';
import { Integrations } from '@/core/observability/observability.constants';
import { fetchWithTimeout, HttpError } from '@/shared/utils/http/http.utils';
import type { LatLng } from '@/shared/utils/geo/geo.utils';
import { GOOGLE_STATIC_MAPS_URL, GoogleConfig } from '../config/google.config';

@Injectable()
export class GoogleStaticMapsService {
    constructor(
        private readonly google: GoogleConfig,
        private readonly calls: IntegrationCallService,
    ) {}

    /** Renders a static map image with numbered markers (trip recap §3.12). Proxied, so the key stays server-side. */
    async render(params: { markers: (LatLng & { label?: string })[]; path?: string; width?: number; height?: number; scale?: 1 | 2 }) {
        const width = Math.min(640, params.width ?? 640);
        const height = Math.min(640, params.height ?? 400);
        const qs = new URLSearchParams({ size: `${width}x${height}`, scale: String(params.scale ?? 2), maptype: 'roadmap', key: this.google.apiKey });
        const url = new URL(GOOGLE_STATIC_MAPS_URL);
        url.search = qs.toString();
        // Up to ~60 markers keep the URL under the 16k limit.
        for (const m of params.markers.slice(0, 60)) {
            url.searchParams.append('markers', `size:mid|color:0xcc785c|${m.label ? `label:${m.label}|` : ''}${m.lat.toFixed(5)},${m.lng.toFixed(5)}`);
        }
        if (params.path) url.searchParams.append('path', `color:0xcc785cff|weight:4|enc:${params.path}`);
        if (!params.markers.length) {
            url.searchParams.set('zoom', '2');
            url.searchParams.set('center', '30,0');
        }
        return this.calls.track(Integrations.GOOGLE_STATIC_MAPS, 'static_map', async (signal) => {
            const res = await fetchWithTimeout(url.toString(), { signal });
            if (!res.ok) throw new HttpError(res.status, `Static map failed (${res.status})`);
            return { body: Buffer.from(await res.arrayBuffer()), contentType: res.headers.get('content-type') ?? 'image/png' };
        });
    }
}
