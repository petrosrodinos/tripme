export const OrgRoles = { OWNER: "OWNER", GUIDE: "GUIDE" } as const;
export type OrgRole = (typeof OrgRoles)[keyof typeof OrgRoles];

export const TripStatuses = { UPCOMING: "upcoming", ONGOING: "ongoing", PAST: "past" } as const;
export type TripStatus = (typeof TripStatuses)[keyof typeof TripStatuses];
export type TripFilter = TripStatus | "all";

export interface AgencySummary {
    id: string;
    name: string;
    /** My role in the agency. */
    role: OrgRole;
    trip_count: number;
    staff_count: number;
    created_at: string;
}

export interface AgencyStaff {
    user_id: string;
    name: string;
    email: string;
    role: OrgRole;
    joined_at: string;
}

/** A group a team member leads on one of the agency's trips. */
export interface StaffGroup {
    group_id: string;
    group_name: string;
    traveller_count: number;
    trip: { id: string; name: string; starts_on: string; ends_on: string; status: TripStatus };
}

/** One team member: profile, and the groups they lead across the agency's trips. */
export interface StaffDetail extends AgencyStaff {
    phone: string | null;
    job_title: string | null;
    languages: string | null;
    /** Owners only. */
    notes: string | null;
    /** I may edit this profile (I'm an owner, or it's me). */
    can_edit: boolean;
    stats: { ongoing: number; upcoming: number; past: number; trips: number; travellers: number };
    groups: StaffGroup[];
}

export interface StaffUpdateInput {
    role?: OrgRole;
    job_title?: string | null;
    languages?: string | null;
    notes?: string | null;
}

/** Someone invited to the team who hasn't created a TripMe account yet (owners see these). */
export interface AgencyInvite {
    id: string;
    email: string;
    role: OrgRole;
    invited_by: string | null;
    created_at: string;
    expires_at: string;
    /** Invite link: they sign up (email prefilled) or sign in, then join. */
    invite_url: string;
}

export interface AgencyDetail extends AgencySummary {
    staff: AgencyStaff[];
    invites: AgencyInvite[];
}

export interface AddStaffResult extends AgencyDetail {
    /** Set when the email had no account: they were invited to sign up. */
    invite: { email: string; invite_url: string; email_sent: boolean } | null;
}

export interface AgencyInvitePreview {
    email: string;
    role: OrgRole;
    organization_name: string;
    invited_by: string | null;
}

export interface TripSummary {
    id: string;
    name: string;
    description: string | null;
    /** YYYY-MM-DD */
    starts_on: string;
    ends_on: string;
    status: TripStatus;
    group_count: number;
    traveller_count: number;
}

export interface TripGroup {
    id: string;
    name: string;
    guides: { user_id: string; name: string }[];
    traveller_count: number;
    sharing_count: number;
    pending_invites: number;
    meeting_point: { name: string; meet_at: string | null } | null;
    headcount: { here: number; total: number };
    join_url: string | null;
}

export interface TripDetail extends TripSummary {
    organization: { id: string; name: string };
    role: OrgRole;
    groups: TripGroup[];
    /** Drift alert distance, review link and next-trip offer. */
    settings: {
        drift_alert_m: number | null;
        review_url: string | null;
        next_trip_title: string | null;
        next_trip_text: string | null;
        next_trip_url: string | null;
    };
}

export interface Paginated<T> {
    data: T[];
    pagination: { total: number; page: number; limit: number; total_pages: number; has_next: boolean; has_prev: boolean };
}

export interface TripInput {
    name: string;
    description?: string;
    starts_on: string;
    ends_on: string;
}

export interface TripGroupInput {
    name: string;
    guide_ids: string[];
}
