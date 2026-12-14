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
    /** Agency console (spec §12.7): works in the active agency (switcher; saved in a cookie), so no agency id in the address. */
    console: {
        root: "/console",
        trips: "/console/trips",
        trip: (id: string) => `/console/trips/${id}`,
        customers: "/console/customers",
        customer: (id: string) => `/console/customers/${id}`,
        alerts: "/console/alerts",
        partners: "/console/partners",
        knowledge: "/console/guide",
        team: "/console/team",
        teamMember: (userId: string) => `/console/team/${userId}`,
        settings: "/console/settings",
    },
    agency: {
        /** Old console address (/agency/:agencyId/…, /agency/trips/:id): still opened by older links, redirected to the console. */
        legacy_root: "/agency",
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
