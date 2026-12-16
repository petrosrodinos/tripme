export const ErrorCodes = {
    Lists: {
        DEFAULT_LIST_PROTECTED: 'DEFAULT_LIST_PROTECTED',
        NAME_TAKEN: 'LIST_NAME_TAKEN',
        LIMIT_REACHED: 'LIST_LIMIT_REACHED',
        ITEM_LIMIT_REACHED: 'LIST_ITEM_LIMIT_REACHED',
    },
    Conversations: {
        MESSAGE_LIMIT_REACHED: 'CONVERSATION_MESSAGE_LIMIT_REACHED',
        AI_UNAVAILABLE: 'AI_UNAVAILABLE',
    },
    Integrations: {
        BUDGET_EXHAUSTED: 'BUDGET_EXHAUSTED',
        UNAVAILABLE: 'INTEGRATION_UNAVAILABLE',
    },
    RateLimit: {
        TOO_MANY_REQUESTS: 'TOO_MANY_REQUESTS',
    },
    Journal: {
        PHOTO_LIMIT_REACHED: 'JOURNAL_PHOTO_LIMIT_REACHED',
        STORAGE_LIMIT_REACHED: 'JOURNAL_STORAGE_LIMIT_REACHED',
    },
    Users: {
        PHONE_TAKEN: 'phone_taken',
        EMAIL_TAKEN: 'email_taken',
    },
    Groups: {
        LIMIT_REACHED: 'GROUP_LIMIT_REACHED',
        MEMBER_LIMIT_REACHED: 'GROUP_MEMBER_LIMIT_REACHED',
        ALREADY_MEMBER: 'GROUP_ALREADY_MEMBER',
        CANNOT_INVITE_SELF: 'GROUP_CANNOT_INVITE_SELF',
        INVITE_INVALID: 'GROUP_INVITE_INVALID',
        OWNER_ONLY: 'GROUP_OWNER_ONLY',
        MEETING_POINT_CREATOR_ONLY: 'GROUP_MEETING_POINT_CREATOR_ONLY',
        /** Only the agency's staff can do this in a trip group. */
        STAFF_ONLY: 'GROUP_STAFF_ONLY',
        /** The action exists only for agency trip groups. */
        TRIP_GROUP_ONLY: 'GROUP_TRIP_GROUP_ONLY',
        INVITE_CONTACT_REQUIRED: 'GROUP_INVITE_CONTACT_REQUIRED',
        /** Travellers of an agency trip group can't leave it themselves. */
        TRIP_TRAVELLER_CANNOT_LEAVE: 'GROUP_TRIP_TRAVELLER_CANNOT_LEAVE',
    },
    Agencies: {
        OWNER_ONLY: 'AGENCY_OWNER_ONLY',
        LIMIT_REACHED: 'AGENCY_LIMIT_REACHED',
        STAFF_LIMIT_REACHED: 'AGENCY_STAFF_LIMIT_REACHED',
        /** No TripMe account uses this email. */
        USER_NOT_FOUND: 'AGENCY_USER_NOT_FOUND',
        ALREADY_MEMBER: 'AGENCY_ALREADY_MEMBER',
        /** An agency must keep at least one owner. */
        LAST_OWNER: 'AGENCY_LAST_OWNER',
        /** Guides of a trip group must work for the agency. */
        NOT_STAFF: 'AGENCY_NOT_STAFF',
        TRIP_DATES_INVALID: 'AGENCY_TRIP_DATES_INVALID',
        GROUP_LIMIT_REACHED: 'AGENCY_GROUP_LIMIT_REACHED',
        /** The staff invite link is unknown, used or expired. */
        INVITE_NOT_FOUND: 'AGENCY_INVITE_NOT_FOUND',
        /** Another agency already uses this custom domain. */
        DOMAIN_TAKEN: 'AGENCY_DOMAIN_TAKEN',
        /** Custom domains must be subdomains (trips.acme.com), not bare domains (acme.com). */
        DOMAIN_NOT_SUBDOMAIN: 'AGENCY_DOMAIN_NOT_SUBDOMAIN',
        /** The customer's email or phone already belongs to another customer of the agency. */
        CUSTOMER_EXISTS: 'AGENCY_CUSTOMER_EXISTS',
        /** A customer needs an email or a phone number. */
        CUSTOMER_CONTACT_REQUIRED: 'AGENCY_CUSTOMER_CONTACT_REQUIRED',
        KNOWLEDGE_LIMIT_REACHED: 'AGENCY_KNOWLEDGE_LIMIT_REACHED',
        ITINERARY_LIMIT_REACHED: 'AGENCY_ITINERARY_LIMIT_REACHED',
        /** Itinerary day outside the trip's dates. */
        ITINERARY_DAY_OUTSIDE_TRIP: 'AGENCY_ITINERARY_DAY_OUTSIDE_TRIP',
        PARTNER_LIMIT_REACHED: 'AGENCY_PARTNER_LIMIT_REACHED',
        /** Not a traveller (or staff) of this trip. */
        NOT_ON_TRIP: 'AGENCY_NOT_ON_TRIP',
        /** Emergency cards are visible to staff only while the trip runs. */
        TRIP_NOT_RUNNING: 'AGENCY_TRIP_NOT_RUNNING',
        /** The weather suggestion can no longer be applied (items changed or gone). */
        SUGGESTION_STALE: 'AGENCY_SUGGESTION_STALE',
        AI_UNAVAILABLE: 'AGENCY_AI_UNAVAILABLE',
        /** A staff invite is accepted only by the account with the invited email. */
        INVITE_EMAIL_MISMATCH: 'AGENCY_INVITE_EMAIL_MISMATCH',
    },
    OfflinePacks: {
        LIMIT_REACHED: 'OFFLINE_PACK_LIMIT_REACHED',
        AREA_TOO_LARGE: 'OFFLINE_PACK_AREA_TOO_LARGE',
    },
} as const;
