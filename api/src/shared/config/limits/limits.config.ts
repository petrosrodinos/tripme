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
        /** Custom domain polling (CustomDomainService): DNS changes show within minutes to hours. */
        customDomain: {
            /** Right after the domain is entered: every minute for an hour… */
            freshForMs: 60 * 60 * 1000,
            freshIntervalMs: 60 * 1000,
            /** …then every 10 minutes for 3 days… */
            patientForMs: 3 * 24 * 60 * 60 * 1000,
            patientIntervalMs: 10 * 60 * 1000,
            /** …then every 6 hours (the "Check now" button checks at once). */
            slowIntervalMs: 6 * 60 * 60 * 1000,
            /** A live domain is re-checked this often (records removed, certificate lost). */
            activeRecheckMs: 6 * 60 * 60 * 1000,
            /** Domains checked per cron run (each check is a few DNS lookups and an HTTPS probe). */
            perRun: 20,
        },
        nameMax: 80,
        tripNameMax: 80,
        tripDescriptionMax: 2000,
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
        /** CRM */
        customerNotesMax: 4000,
        customerTagsMax: 12,
        customerTagMax: 30,
        /** Agency knowledge for the AI guide (§12.9). */
        knowledgeTitleMax: 120,
        knowledgeBodyMax: 20_000,
        maxKnowledgeEntries: 200,
        /** Characters of agency + trip knowledge put in front of the model per answer. */
        knowledgeGroundingChars: 24_000,
        /** Itinerary (§12.8) */
        maxItineraryItems: 400,
        itineraryTitleMax: 120,
        itineraryNotesMax: 2000,
        /** Announcements (§12.10) */
        announcementMax: 500,
        announcementsPerHour: 30,
        /** Drift alert distance range, metres. */
        driftMinMeters: 100,
        driftMaxMeters: 20_000,
        /** A new drift alert for the same traveller waits this long after the last one. */
        driftCooldownMs: 30 * 60 * 1000,
        /** Missed meeting point: checked this long after the meeting time. */
        missedMeetingGraceMs: 5 * 60 * 1000,
        /** Weather replanning: rain chance that flags an outdoor stop, and how far ahead (hours) we look. */
        weatherRainThreshold: 60,
        weatherLookaheadHours: 36,
        /** How long "is this origin an agency's custom domain?" is cached for CORS. */
        customDomainCorsCacheMs: 5 * 60 * 1000,
        /** Partner places (§12.11) */
        maxPartners: 200,
        partnerNoteMax: 500,
        /** "Ask your guide" (§12.9) */
        tripQuestionMax: 1000,
        tripQuestionsPerHour: 30,
        /** Logo upload */
        maxLogoBytes: 2 * 1024 * 1024,
        /** Signed logo URLs live this long (the storage maximum is 7 days). */
        logoUrlMinutes: 6 * 24 * 60,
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
