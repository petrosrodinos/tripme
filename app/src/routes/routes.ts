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
    profile: {
        root: "/profile",
        conversations: "/profile/conversations",
        offline: "/profile/offline",
        privacy: "/profile/privacy",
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

/** Query param that opens the place sheet on any screen (e.g. `?place=<id>`). */
export const PLACE_PARAM = "place";
/** Query param that opens a conversation inside the place sheet. */
export const CONVERSATION_PARAM = "conversation";
