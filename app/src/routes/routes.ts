export const Routes = {
    root: "/",
    auth: {
        root: "/auth",
        sign_in: "/auth/sign-in",
        sign_up: "/auth/sign-up",
        forgot_password: "/auth/forgot-password",
        reset_password: "/auth/reset-password",
    },
    explore: "/explore",
    routes: {
        root: "/routes",
        planner: "/routes/new",
        saved: (id: string) => `/routes/${id}`,
        day_plan: "/routes/day-plan",
    },
    saved: {
        root: "/saved",
        journal: "/saved/journal",
        list: (id: string) => `/saved/lists/${id}`,
        recap: "/saved/journal/recap",
    },
    groups: {
        root: "/groups",
        detail: (id: string) => `/groups/${id}`,
    },
    join: (token: string) => `/join/${token}`,
    /** A traveller's agency trip: itinerary, announcements, extras, SOS, ask the guide. */
    trip: {
        detail: (id: string) => `/trip/${id}`,
        recap: (id: string) => `/trip/${id}/recap`,
    },
    agency: {
        root: "/agency",
        detail: (id: string) => `/agency/${id}`,
        /** Old trip address (no agency in it): redirects to the trip inside its agency's dashboard. */
        trip: (id: string) => `/agency/trips/${id}`,
        trips: (agencyId: string) => `/agency/${agencyId}/trips`,
        agency_trip: (agencyId: string, tripId: string) => `/agency/${agencyId}/trips/${tripId}`,
        customers: (agencyId: string) => `/agency/${agencyId}/customers`,
        customer: (agencyId: string, customerId: string) => `/agency/${agencyId}/customers/${customerId}`,
        alerts: (agencyId: string) => `/agency/${agencyId}/alerts`,
        partners: (agencyId: string) => `/agency/${agencyId}/partners`,
        knowledge: (agencyId: string) => `/agency/${agencyId}/guide`,
        team: (agencyId: string) => `/agency/${agencyId}/team`,
        settings: (agencyId: string) => `/agency/${agencyId}/settings`,
        /** Staff invite link (works signed in or out). */
        invite: (token: string) => `/agency-invite/${token}`,
    },
    profile: {
        root: "/profile",
        conversations: "/profile/conversations",
        offline: "/profile/offline",
        privacy: "/profile/privacy",
        account: "/profile/account",
        /** Old address of the password screen; now part of Account. */
        password: "/profile/password",
        install: "/profile/install",
    },
    admin: {
        root: "/admin",
        integrations: "/admin/integrations",
        usage: "/admin/usage",
        jobs: "/admin/jobs",
        summaries: "/admin/summaries",
    },
    privacy: "/privacy",
};

/**
 * Where to go after signing in / up: the protected page that sent the user to the auth screens
 * (`state.from`, e.g. a group join link), otherwise Explore. Only in-app paths are honoured.
 */
export const returnPathFrom = (state: unknown): string => {
    const from = (state as { from?: unknown } | null)?.from;
    return typeof from === "string" && from.startsWith("/") && !from.startsWith("//") && !from.startsWith(Routes.auth.root) ? from : Routes.explore;
};

/** Query param that opens the place sheet on any screen (e.g. `?place=<id>`). */
export const PLACE_PARAM = "place";
/** Query param that opens a conversation inside the place sheet. */
export const CONVERSATION_PARAM = "conversation";
