import { Injectable } from '@nestjs/common';
import { IntegrationCallService } from '@/core/observability/integration-call.service';
import { Integrations } from '@/core/observability/observability.constants';
import { fetchJson, fetchWithTimeout, HttpError } from '@/shared/utils/http/http.utils';
import type { LatLng } from '@/shared/utils/geo/geo.utils';
import { normalizeGoogleHours } from '@/shared/utils/time/opening-hours.utils';
import { GOOGLE_PLACES_BASE, GoogleConfig, PlacesFieldMasks } from '../config/google.config';
import type { AutocompleteSuggestion, GooglePlace } from '../interfaces/google.interfaces';

/** Google Places API (New) adapter. Every call is tracked, field-masked and normalized. */
@Injectable()
export class GooglePlacesService {
    constructor(
        private readonly google: GoogleConfig,
        private readonly calls: IntegrationCallService,
    ) {}

    private headers(fieldMask: string) {
        return { 'X-Goog-Api-Key': this.google.apiKey, 'X-Goog-FieldMask': fieldMask };
    }

    async nearby(params: { center: LatLng; radiusM: number; types: string[]; language: string; maxResults?: number; rank?: 'POPULARITY' | 'DISTANCE' }): Promise<GooglePlace[]> {
        const body = {
            includedTypes: params.types,
            maxResultCount: Math.min(20, params.maxResults ?? 20),
            rankPreference: params.rank ?? 'POPULARITY',
            languageCode: params.language,
            locationRestriction: { circle: { center: { latitude: params.center.lat, longitude: params.center.lng }, radius: Math.min(50000, params.radiusM) } },
        };
        const data = await this.calls.track(Integrations.GOOGLE_PLACES, 'nearby_search', (signal) =>
            fetchJson(`${GOOGLE_PLACES_BASE}/places:searchNearby`, { body, headers: this.headers(PlacesFieldMasks.nearbyList), signal }),
        );
        return (data?.places ?? []).map((p: any) => this.normalize(p));
    }

    async textSearch(params: {
        query: string;
        language: string;
        bias?: { center: LatLng; radiusM: number };
        includedType?: string;
        maxResults?: number;
        polyline?: string;
        fieldMask?: string;
    }): Promise<GooglePlace[]> {
        const body: Record<string, unknown> = {
            textQuery: params.query,
            languageCode: params.language,
            pageSize: Math.min(20, params.maxResults ?? 10),
        };
        if (params.includedType) body.includedType = params.includedType;
        if (params.bias) {
            body.locationBias = { circle: { center: { latitude: params.bias.center.lat, longitude: params.bias.center.lng }, radius: Math.min(50000, params.bias.radiusM) } };
        }
        if (params.polyline) body.searchAlongRouteParameters = { polyline: { encodedPolyline: params.polyline } };
        const sku = params.polyline ? 'text_search_along_route' : 'text_search';
        const data = await this.calls.track(Integrations.GOOGLE_PLACES, sku, (signal) =>
            fetchJson(`${GOOGLE_PLACES_BASE}/places:searchText`, { body, headers: this.headers(params.fieldMask ?? PlacesFieldMasks.search), signal }),
        );
        return (data?.places ?? []).map((p: any) => this.normalize(p));
    }

    async details(googlePlaceId: string, language: string, fieldMask = PlacesFieldMasks.details): Promise<GooglePlace | null> {
        const sku = fieldMask === PlacesFieldMasks.hours ? 'place_details_hours' : fieldMask === PlacesFieldMasks.address ? 'place_details_address' : 'place_details';
        try {
            const data = await this.calls.track(Integrations.GOOGLE_PLACES, sku, (signal) =>
                fetchJson(`${GOOGLE_PLACES_BASE}/places/${encodeURIComponent(googlePlaceId)}?languageCode=${encodeURIComponent(language)}`, {
                    headers: this.headers(fieldMask),
                    signal,
                }),
            );
            return data ? this.normalize(data) : null;
        } catch (e) {
            if (e instanceof HttpError && e.status === 404) return null;
            throw e;
        }
    }

    async autocomplete(params: { input: string; sessionToken?: string; language: string; bias?: LatLng; origin?: LatLng }): Promise<AutocompleteSuggestion[]> {
        const body: Record<string, unknown> = { input: params.input, languageCode: params.language, includeQueryPredictions: false };
        if (params.sessionToken) body.sessionToken = params.sessionToken;
        if (params.bias) body.locationBias = { circle: { center: { latitude: params.bias.lat, longitude: params.bias.lng }, radius: 20000 } };
        if (params.origin) body.origin = { latitude: params.origin.lat, longitude: params.origin.lng };
        const data = await this.calls.track(
            Integrations.GOOGLE_PLACES,
            'autocomplete',
            (signal) => fetchJson(`${GOOGLE_PLACES_BASE}/places:autocomplete`, { body, headers: { 'X-Goog-Api-Key': this.google.apiKey }, signal }),
            { retries: 0, timeoutMs: 4000 },
        );
        return (data?.suggestions ?? [])
            .map((s: any) => s.placePrediction)
            .filter(Boolean)
            .map((p: any) => ({
                google_place_id: p.placeId,
                text: p.text?.text ?? '',
                main_text: p.structuredFormat?.mainText?.text ?? p.text?.text ?? '',
                secondary_text: p.structuredFormat?.secondaryText?.text,
                types: p.types ?? [],
                distance_m: p.distanceMeters,
            }));
    }

    /** Fetches photo bytes so the API key never reaches the client. */
    async photo(photoName: string, maxWidth: number): Promise<{ body: Buffer; contentType: string }> {
        if (!/^places\/[^/]+\/photos\/[^/]+$/.test(photoName)) throw new HttpError(400, 'Invalid photo reference');
        return this.calls.track(Integrations.GOOGLE_PLACES, 'place_photo', async (signal) => {
            const res = await fetchWithTimeout(`${GOOGLE_PLACES_BASE}/${photoName}/media?maxWidthPx=${Math.min(1600, Math.max(64, maxWidth))}&key=${this.google.apiKey}`, { signal });
            if (!res.ok) throw new HttpError(res.status, `Photo fetch failed (${res.status})`);
            return { body: Buffer.from(await res.arrayBuffer()), contentType: res.headers.get('content-type') ?? 'image/jpeg' };
        });
    }

    private normalize(p: any): GooglePlace {
        return {
            google_place_id: p.id,
            name: p.displayName?.text ?? '',
            location: { lat: p.location?.latitude, lng: p.location?.longitude },
            types: p.types ?? [],
            primary_type: p.primaryType,
            rating: p.rating,
            rating_count: p.userRatingCount,
            short_address: p.shortFormattedAddress,
            address: p.formattedAddress ?? p.shortFormattedAddress,
            country_code: (p.addressComponents ?? []).find((c: any) => c.types?.includes('country'))?.shortText?.toUpperCase(),
            photos: (p.photos ?? []).slice(0, 10).map((ph: any) => ({
                name: ph.name,
                width: ph.widthPx,
                height: ph.heightPx,
                attributions: (ph.authorAttributions ?? []).map((a: any) => ({ name: a.displayName, uri: a.uri })),
            })),
            hours: normalizeGoogleHours(p.regularOpeningHours, p.currentOpeningHours, p.utcOffsetMinutes),
            utc_offset_minutes: p.utcOffsetMinutes ?? null,
            website: p.websiteUri,
            phone: p.internationalPhoneNumber,
            price_level: p.priceLevel,
            wheelchair_accessible_entrance: p.accessibilityOptions?.wheelchairAccessibleEntrance ?? null,
            editorial_summary: p.editorialSummary?.text,
            google_maps_uri: p.googleMapsUri,
            business_status: p.businessStatus,
        };
    }
}
