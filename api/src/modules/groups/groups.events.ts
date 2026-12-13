import type { LatLng } from '@/shared/utils/geo/geo.utils';

/** Trip-group activity other modules react to (the agency CRM, trip alerts) without importing groups' internals. */
export const TripGroupEvents = {
    /** An agency invited a traveller (by email and / or phone) into a trip group. */
    TRAVELLER_INVITED: 'trip-group.traveller-invited',
    /** A traveller joined a trip group. */
    TRAVELLER_JOINED: 'trip-group.traveller-joined',
    /** A traveller sharing with trip groups sent a position. */
    TRAVELLER_LOCATION: 'trip-group.traveller-location',
} as const;

export interface TravellerInvitedEvent {
    orgId: string;
    tripId: string;
    groupId: string;
    email?: string;
    phone?: string;
    name?: string;
    userId?: string;
}

export interface TravellerJoinedEvent {
    groupId: string;
    userId: string;
}

export interface TravellerLocationEvent {
    userId: string;
    point: LatLng;
    /** Trip groups the position went to. */
    groupIds: string[];
}
