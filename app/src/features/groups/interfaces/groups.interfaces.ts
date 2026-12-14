/** GUIDE: an agency's guide (tour leader) in a trip group. */
export const GroupRoles = { OWNER: "OWNER", MEMBER: "MEMBER", GUIDE: "GUIDE" } as const;
export type GroupRole = (typeof GroupRoles)[keyof typeof GroupRoles];

export const ArrivalSources = { AUTO: "AUTO", MANUAL: "MANUAL" } as const;
export type ArrivalSource = (typeof ArrivalSources)[keyof typeof ArrivalSources];

/** Counted at the trip group's meeting point: from their shared location, or ticked by a guide. */
export interface Arrival {
    source: ArrivalSource;
    arrived_at: string;
}

/** The agency trip a group belongs to. */
export interface TripRef {
    id: string;
    name: string;
    starts_on: string;
    ends_on: string;
    organization: { id: string; name: string };
}

export interface MemberLocation {
    lat: number;
    lng: number;
    accuracy: number | null;
    heading: number | null;
    updated_at: string;
}

export interface GroupMember {
    user_id: string;
    name: string;
    role: GroupRole;
    sharing_enabled: boolean;
    joined_at: string;
    /** Only while the member shares their location with the group. */
    location: MemberLocation | null;
    /** Agency staff of a trip group only. */
    phone?: string | null;
    email?: string | null;
    /** Agency staff of a trip group only: null = not at the meeting point yet. */
    arrival?: Arrival | null;
}

export interface GroupInvite {
    id: string;
    phone: string | null;
    email: string | null;
    /** Name the agency gave the traveller. */
    name: string | null;
    invitee_name: string | null;
    invited_by: string | null;
    status: string;
    expires_at: string;
    created_at: string;
}

export interface GroupSummary {
    id: string;
    name: string;
    role: GroupRole;
    /** Set for an agency trip group. */
    trip: TripRef | null;
    sharing_enabled: boolean;
    member_count: number;
    sharing_count: number;
    created_at: string;
}

/** Where the group meets; any member can set, move or clear it. */
export interface MeetingPoint {
    name: string;
    lat: number;
    lng: number;
    address: string | null;
    /** Set when picked from search: the place sheet can open it. */
    place_id: string | null;
    google_place_id: string | null;
    /** When the group should be there (ISO), if set. */
    meet_at: string | null;
    set_by: { user_id: string; name: string } | null;
    updated_at: string;
}

/** Who is at the meeting point (agency staff of a trip group); travellers only. */
export interface Headcount {
    meet_at: string | null;
    here: number;
    total: number;
}

export interface SetMeetingPointInput {
    name: string;
    lat: number;
    lng: number;
    address?: string;
    place_id?: string;
    google_place_id?: string;
    meet_at?: string | null;
}

export const GroupAccessTypes = { MEMBER: "MEMBER", STAFF: "STAFF" } as const;
export type GroupAccess = (typeof GroupAccessTypes)[keyof typeof GroupAccessTypes];

export interface GroupDetail extends GroupSummary {
    /** STAFF: the caller works for the agency running the trip (and may not be in the group). */
    access: GroupAccess;
    /** Invite / remove members, set the meeting point, tick arrivals. */
    can_manage: boolean;
    /** Rename / delete the group. */
    can_edit: boolean;
    /** Travellers of a trip group see the guides and themselves only. */
    members: GroupMember[];
    invites: GroupInvite[];
    meeting_point: MeetingPoint | null;
    /** Trip group join link anyone can use (staff only; null when off). */
    join_url: string | null;
    headcount: Headcount | null;
}

export interface MyInvite {
    id: string;
    group: { id: string; name: string; member_count: number };
    trip: { name: string; organization_name: string } | null;
    invited_by: string | null;
    expires_at: string;
    created_at: string;
}

export interface InvitePreview {
    group: { id: string; name: string; member_count: number };
    trip: { name: string; organization_name: string } | null;
    invited_by: string | null;
    expires_at: string;
    already_member: boolean;
    /** The address an agency emailed this invite to (sign-up fills it in and locks it). */
    email: string | null;
    /** The number the invite was sent to (sign-up fills it in and locks it). */
    phone: string | null;
    /** An account already exists for the invited email or number: sign in instead of signing up. `hint` is that account's email, masked. */
    existing_account: { matched_on: "email" | "phone"; hint: string } | null;
}

export type InviteDelivery = "in_app" | "link_only";

export interface CreateInviteInput {
    phone?: string;
    email?: string;
    name?: string;
}

export interface CreateInviteResult {
    invite: { id: string; phone: string | null; email: string | null; expires_at: string };
    delivered: InviteDelivery;
    email_sent: boolean;
    share_url: string;
}

export interface BulkInviteRow {
    name?: string;
    phone?: string;
    email?: string;
}

export interface BulkInviteResult {
    results: { index: number; ok: boolean; delivered?: InviteDelivery; email_sent?: boolean; error?: string }[];
    created: number;
    failed: number;
}

export interface JoinResult {
    group_id: string;
    already_member: boolean;
}

export interface LocationUpdate {
    lat: number;
    lng: number;
    accuracy?: number | null;
    heading?: number | null;
}

/** Events on the group's live stream. */
export const GroupStreamEvents = {
    SNAPSHOT: "snapshot",
    LOCATION: "location",
    MEMBER_UPDATED: "member_updated",
    MEMBER_LEFT: "member_left",
    GROUP_UPDATED: "group_updated",
    INVITES_UPDATED: "invites_updated",
    MEETING_POINT: "meeting_point",
    REMOVED: "removed",
    /** Agency staff only: someone arrived at / was unticked from the meeting point. */
    HEADCOUNT: "headcount",
} as const;

export interface HeadcountEvent {
    headcount: Headcount;
    user_id?: string;
    arrival?: Arrival | null;
}

export interface GroupSnapshot {
    group: { id: string; name: string };
    members: GroupMember[];
    meeting_point: MeetingPoint | null;
    headcount: Headcount | null;
}

export interface LocationEvent extends MemberLocation {
    user_id: string;
}

/** Server-sent events on GET /invites/stream (the signed-in user's own invites). */
export const InviteStreamEvents = {
    INVITES_UPDATED: "invites_updated",
} as const;

/** `received` is set when a new invite just arrived. */
export interface InvitesUpdatedEvent {
    received?: { group_name: string; invited_by: string | null };
}
