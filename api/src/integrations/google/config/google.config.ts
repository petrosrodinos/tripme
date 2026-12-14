import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export const GOOGLE_PLACES_BASE = 'https://places.googleapis.com/v1';
export const GOOGLE_ROUTES_BASE = 'https://routes.googleapis.com';
export const GOOGLE_STATIC_MAPS_URL = 'https://maps.googleapis.com/maps/api/staticmap';

/** Field masks (§4.3): request only what each screen needs. */
export const PlacesFieldMasks = {
    nearbyList: [
        'places.id',
        'places.displayName',
        'places.location',
        'places.types',
        'places.primaryType',
        'places.rating',
        'places.userRatingCount',
        'places.photos',
        'places.regularOpeningHours',
        'places.currentOpeningHours',
        'places.utcOffsetMinutes',
        'places.shortFormattedAddress',
    ].join(','),
    search: [
        'places.id',
        'places.displayName',
        'places.location',
        'places.types',
        'places.primaryType',
        'places.shortFormattedAddress',
        'places.rating',
        'places.userRatingCount',
        'places.photos',
    ].join(','),
    details: [
        'id',
        'displayName',
        'location',
        'types',
        'primaryType',
        'formattedAddress',
        'shortFormattedAddress',
        'rating',
        'userRatingCount',
        'photos',
        'regularOpeningHours',
        'currentOpeningHours',
        'utcOffsetMinutes',
        'websiteUri',
        'internationalPhoneNumber',
        'priceLevel',
        'accessibilityOptions',
        'editorialSummary',
        'googleMapsUri',
        'businessStatus',
    ].join(','),
    hours: ['id', 'regularOpeningHours', 'currentOpeningHours', 'utcOffsetMinutes'].join(','),
    /** A place picked in a form (itinerary, partner): where it is and its postal address only. */
    address: ['id', 'displayName', 'location', 'formattedAddress', 'shortFormattedAddress', 'addressComponents'].join(','),
};

@Injectable()
export class GoogleConfig {
    constructor(private readonly config: ConfigService) {}

    get apiKey(): string {
        const key = this.config.get<string>('GOOGLE_MAPS_API_KEY');
        if (!key) throw new ServiceUnavailableException('Google Maps Platform is not configured');
        return key;
    }

    get isConfigured(): boolean {
        return !!this.config.get<string>('GOOGLE_MAPS_API_KEY');
    }
}
