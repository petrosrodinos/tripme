/** Product limits and tunables (spec §3, §4.3, §7.1). Change here, not in services. */
export const Limits = {
    nearby: {
        radii: [500, 1000, 2000, 5000, 10000],
        defaultRadius: 1000,
        cacheTtlMs: 15 * 60 * 1000,
        gridCellMeters: 500,
        maxGoogleResultsPerCategory: 20,
        maxWikipediaResults: 50,
        prewarmTopN: 10,
    },
    movement: { walkMeters: 150, driveMeters: 1000 },
    google: {
        detailsTtlMs: 24 * 60 * 60 * 1000,
        coordinatesTtlMs: 30 * 24 * 60 * 60 * 1000,
    },
    wikimedia: {
        ttlMs: 7 * 24 * 60 * 60 * 1000,
        /** Max characters of one article used as AI grounding. */
        articleMaxChars: 8000,
        /** Max articles (different language editions of the same topic) read for one place. */
        maxArticles: 3,
    },
    summary: {
        // v2: grounded on full articles (all language editions) instead of the lead paragraph only.
        promptVersion: 'v2',
        groundingChars: { SHORT: 10000, LONG: 16000 },
        shortWords: [60, 120],
        longWords: 250,
        cacheMissesPerHour: 40,
    },
    qa: {
        // v2: full multi-language articles in context; longer answers for broad questions.
        promptVersion: 'v2',
        maxQuestionChars: 500,
        historyMessages: 20,
        maxMessagesPerConversation: 100,
        maxWebSearchesPerAnswer: 3,
        perHour: 30,
        perDay: 150,
        maxOutputTokens: 1200,
        groundingChars: 14000,
    },
    lists: { maxLists: 100, maxItemsPerList: 1000, nameMax: 60, noteMax: 500 },
    journal: { maxPhotosPerPlace: 10, maxBytesPerUser: 200 * 1024 * 1024, maxUploadBytes: 8 * 1024 * 1024 },
    routes: {
        maxStops: 5,
        maxDayPlanStops: 12,
        corridorMin: 100,
        corridorMax: 10000,
        corridorDefaults: { WALK: 300, BICYCLE: 1000, DRIVE: 3000 },
        maxDepartureDaysAhead: 7,
        proximityMeters: { WALK: 200, BICYCLE: 500, DRIVE: 1000 },
    },
    dayPlan: { maxCandidates: 60, minCandidates: 4, windowToleranceMin: 15, perHour: 10, perDay: 30 },
    identify: { innerRadius: 300, outerRadius: 1000, minCandidates: 3, maxCandidates: 15, perHour: 20, maxUploadBytes: 3 * 1024 * 1024 },
    rainAlerts: {
        /** Alert when rain is likely to start within this many minutes. */
        lookaheadMinutes: 90,
        /** At most one rain alert per device in this window. */
        cooldownMs: 6 * 60 * 60 * 1000,
        /** Only areas reported by a device in the last day (the user is probably still there). */
        areaMaxAgeMs: 24 * 60 * 60 * 1000,
        /** No alerts before / from these local hours. */
        quietBeforeHour: 8,
        quietFromHour: 21,
    },
    groups: {
        /** Groups a user can belong to. */
        maxPerUser: 20,
        maxMembers: 30,
        nameMax: 60,
        invitesPerHour: 20,
        inviteTtlMs: 7 * 24 * 60 * 60 * 1000,
        /** Location updates closer together than this are ignored. */
        locationMinIntervalMs: 4000,
        /** Last positions older than this are deleted. */
        locationRetentionMs: 7 * 24 * 60 * 60 * 1000,
    },
    weather: { cacheTtlMs: 30 * 60 * 1000, gridCellMeters: 10000 },
    /** Agency edition (spec §12.7). */
    agency: {
        nameMax: 80,
        tripNameMax: 80,
        /** Agencies a user can own or work for. */
        maxPerUser: 10,
        maxStaff: 50,
        /** A staff invite for someone without an account stays valid this long. */
        staffInviteTtlMs: 14 * 24 * 60 * 60 * 1000,
        maxTripDays: 60,
        maxGroupsPerTrip: 20,
        /** Members of a trip group (travellers + guides). */
        maxGroupMembers: 200,
        /** Rows in one invite request (CSV import). */
        maxBulkInvites: 200,
        invitesPerHour: 1000,
        /** A traveller sharing their location this close to the meeting point is counted as there. */
        arrivalRadiusMeters: 75,
        /** Location sharing in trip groups turns off this long after the trip's last day (time zones). */
        tripEndGraceMs: 36 * 60 * 60 * 1000,
    },
    offline: { maxPacks: 10, maxPlacesPerPack: 300, buildsPerDay: 5, expiryDays: 30, maxSideKm: 20, pageSize: 50 },
    rateLimits: {
        nearbyPerMinute: 30,
        autocompletePerMinute: 60,
        searchPerMinute: 30,
        detailsPerMinute: 60,
        summaryPerMinute: 60,
        schedulePerMinute: 60,
        weatherPerMinute: 60,
        identifyPerHour: 20,
        offlineBuildsPerDay: 5,
        authPerMinute: 10,
    },
} as const;
