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
        /** A staff invite is accepted only by the account with the invited email. */
        INVITE_EMAIL_MISMATCH: 'AGENCY_INVITE_EMAIL_MISMATCH',
    },
    OfflinePacks: {
        LIMIT_REACHED: 'OFFLINE_PACK_LIMIT_REACHED',
        AREA_TOO_LARGE: 'OFFLINE_PACK_AREA_TOO_LARGE',
    },
} as const;
