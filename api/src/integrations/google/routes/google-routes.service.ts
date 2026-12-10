import { Injectable } from '@nestjs/common';
import { IntegrationCallService } from '@/core/observability/integration-call.service';
import { Integrations } from '@/core/observability/observability.constants';
import { fetchJson } from '@/shared/utils/http/http.utils';
import type { LatLng } from '@/shared/utils/geo/geo.utils';
import { GOOGLE_ROUTES_BASE, GoogleConfig } from '../config/google.config';
import type { ComputedRoute, GoogleTravelMode, RouteMatrixElement } from '../interfaces/google.interfaces';

const parseDuration = (d?: string) => (d ? Math.round(parseFloat(d.replace('s', ''))) : 0);

const waypoint = (p: LatLng & { google_place_id?: string }) => (p.google_place_id ? { placeId: p.google_place_id } : { location: { latLng: { latitude: p.lat, longitude: p.lng } } });

@Injectable()
export class GoogleRoutesService {
    constructor(
        private readonly google: GoogleConfig,
        private readonly calls: IntegrationCallService,
    ) {}

    async computeRoutes(params: {
        origin: LatLng & { google_place_id?: string };
        destination: LatLng & { google_place_id?: string };
        intermediates?: (LatLng & { google_place_id?: string })[];
        mode: GoogleTravelMode;
        departureTime?: Date;
        alternatives?: boolean;
        language?: string;
    }): Promise<ComputedRoute[]> {
        const body: Record<string, unknown> = {
            origin: waypoint(params.origin),
            destination: waypoint(params.destination),
            intermediates: (params.intermediates ?? []).map(waypoint),
            travelMode: params.mode,
            computeAlternativeRoutes: !!params.alternatives && !params.intermediates?.length,
            languageCode: params.language ?? 'en',
            polylineQuality: 'OVERVIEW',
        };
        if (params.mode === 'DRIVE') {
            body.routingPreference = 'TRAFFIC_AWARE';
            if (params.departureTime && params.departureTime.getTime() > Date.now() + 60_000) body.departureTime = params.departureTime.toISOString();
        }
        const fieldMask = 'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline,routes.legs.distanceMeters,routes.legs.duration,routes.description,routes.warnings';
        const data = await this.calls.track(
            Integrations.GOOGLE_ROUTES,
            params.mode === 'DRIVE' ? 'compute_routes_traffic' : 'compute_routes',
            (signal) =>
                fetchJson(`${GOOGLE_ROUTES_BASE}/directions/v2:computeRoutes`, {
                    body,
                    headers: { 'X-Goog-Api-Key': this.google.apiKey, 'X-Goog-FieldMask': fieldMask },
                    signal,
                }),
            { timeoutMs: 10000 },
        );
        return (data?.routes ?? []).map((r: any) => ({
            encoded_polyline: r.polyline?.encodedPolyline ?? '',
            distance_m: r.distanceMeters ?? 0,
            duration_s: parseDuration(r.duration),
            legs: (r.legs ?? []).map((l: any) => ({ distance_m: l.distanceMeters ?? 0, duration_s: parseDuration(l.duration) })),
            description: r.description,
            warnings: r.warnings,
        }));
    }

    /** Travel times between every origin and destination (one call; max 625 elements, 100 with traffic). */
    async computeMatrix(params: { points: LatLng[]; mode: GoogleTravelMode; departureTime?: Date }): Promise<RouteMatrixElement[]> {
        const wps = params.points.map((p) => ({ waypoint: { location: { latLng: { latitude: p.lat, longitude: p.lng } } } }));
        const body: Record<string, unknown> = { origins: wps, destinations: wps, travelMode: params.mode };
        if (params.mode === 'DRIVE' && params.points.length <= 10) {
            body.routingPreference = 'TRAFFIC_AWARE';
            if (params.departureTime && params.departureTime.getTime() > Date.now() + 60_000) body.departureTime = params.departureTime.toISOString();
        }
        const data = await this.calls.track(
            Integrations.GOOGLE_ROUTES,
            'route_matrix',
            (signal) =>
                fetchJson(`${GOOGLE_ROUTES_BASE}/distanceMatrix/v2:computeRouteMatrix`, {
                    body,
                    headers: { 'X-Goog-Api-Key': this.google.apiKey, 'X-Goog-FieldMask': 'originIndex,destinationIndex,duration,distanceMeters,condition' },
                    signal,
                }),
            { timeoutMs: 12000 },
        );
        const rows: any[] = Array.isArray(data) ? data : [];
        return rows.map((e) => ({
            origin_index: e.originIndex ?? 0,
            destination_index: e.destinationIndex ?? 0,
            duration_s: e.condition === 'ROUTE_EXISTS' || e.duration ? parseDuration(e.duration) : null,
            distance_m: e.distanceMeters ?? null,
        }));
    }
}
