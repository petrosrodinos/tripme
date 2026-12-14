import type { OrgRole } from 'generated/prisma';
import type { TripSettingsView } from './workspace.interface';

export interface AgencySummary {
    id: string;
    name: string;
    /** The caller's role in the agency. */
    role: OrgRole;
    trip_count: number;
    staff_count: number;
    created_at: Date;
}

export interface AgencyStaffView {
    user_id: string;
    name: string;
    email: string;
    role: OrgRole;
    joined_at: Date;
}

/** A group a team member leads (or led) on one of the agency's trips. */
export interface StaffGroupView {
    group_id: string;
    group_name: string;
    traveller_count: number;
    trip: { id: string; name: string; starts_on: string; ends_on: string; status: TripStatus };
}

/** One team member: profile, and the groups they lead across the agency's trips. */
export interface StaffDetail {
    user_id: string;
    name: string;
    email: string;
    phone: string | null;
    role: OrgRole;
    joined_at: Date;
    job_title: string | null;
    languages: string | null;
    /** Owners only. */
    notes: string | null;
    /** The caller may edit this profile (owners, or the member themselves). */
    can_edit: boolean;
    stats: { ongoing: number; upcoming: number; past: number; trips: number; travellers: number };
    groups: StaffGroupView[];
}

/** Someone invited to the team who has no TripMe account yet (owners only). */
export interface AgencyInviteView {
    id: string;
    email: string;
    role: OrgRole;
    invited_by: string | null;
    created_at: Date;
    expires_at: Date;
    /** Invite link: sign up (email prefilled) or sign in, then join the agency. */
    invite_url: string;
}

export interface AgencyDetail extends AgencySummary {
    staff: AgencyStaffView[];
    /** Open staff invites; owners only (empty for guides). */
    invites: AgencyInviteView[];
}

export interface AddStaffResult extends AgencyDetail {
    /** Set when the email has no account yet: they were invited to sign up instead. */
    invite: { email: string; invite_url: string; email_sent: boolean } | null;
}

/** Public preview of a staff invite, for the sign-up page. */
export interface AgencyInvitePreview {
    email: string;
    role: OrgRole;
    organization_name: string;
    invited_by: string | null;
}

export type TripStatus = 'upcoming' | 'ongoing' | 'past';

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

export interface TripGroupView {
    id: string;
    name: string;
    guides: { user_id: string; name: string }[];
    traveller_count: number;
    sharing_count: number;
    pending_invites: number;
    meeting_point: { name: string; meet_at: Date | null } | null;
    headcount: { here: number; total: number };
    join_url: string | null;
}

export interface TripDetail extends TripSummary {
    organization: { id: string; name: string };
    /** The caller's role in the agency. */
    role: OrgRole;
    groups: TripGroupView[];
    settings: TripSettingsView;
}
